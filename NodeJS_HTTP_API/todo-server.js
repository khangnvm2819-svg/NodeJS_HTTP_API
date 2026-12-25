
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const FILE = path.join(__dirname, 'todos.json');

let todos = [];
let nextId = 1;

// Đọc dữ liệu từ file
function loadTodos() {
    try {
        if (!fs.existsSync(FILE)) {
            fs.writeFileSync(FILE, '[]', 'utf8');
        }

        const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

        if (!Array.isArray(data)) {
            throw new Error('File JSON phải chứa một mảng!');
        }

        todos = data;

        nextId = todos.reduce(
            (max, todo) => Math.max(max, todo.id),
            0
        ) + 1;

    } catch (error) {
        console.error('Lỗi đọc dữ liệu:', error.message);
        throw error;
    }
}

// Lưu dữ liệu vào file
function saveTodos() {
    const tempFile = FILE + '.tmp';

    fs.writeFileSync(
        tempFile,
        JSON.stringify(todos, null, 2),
        'utf8'
    );

    fs.renameSync(tempFile, FILE);
}

// Trả về JSON
function response(res, status, data) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });

    res.end(JSON.stringify(data, null, 2));
}

// Đọc request body
function getBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        let tooLarge = false;

        req.on('data', chunk => {
            body += chunk;

            if (Buffer.byteLength(body) > 1024 * 1024) {
                tooLarge = true;
                reject(new Error('Dữ liệu vượt quá 1MB!'));
                req.resume();
            }
        });

        req.on('end', () => {
            if (tooLarge) return;

            try {
                resolve(JSON.parse(body));
            } catch (error) {
                reject(new Error('JSON không hợp lệ!'));
            }
        });

        req.on('error', reject);
    });
}

// Kiểm tra dữ liệu
function validateTodo(data, isUpdate = false) {
    if (
        data === null ||
        typeof data !== 'object' ||
        Array.isArray(data)
    ) {
        return 'Dữ liệu phải là object!';
    }

    const allowedFields = ['title', 'completed', 'priority'];

    for (const key of Object.keys(data)) {
        if (!allowedFields.includes(key)) {
            return `Trường ${key} không hợp lệ!`;
        }
    }

    if (!isUpdate && data.title === undefined) {
        return 'Title là bắt buộc!';
    }

    if (data.title !== undefined) {
        if (
            typeof data.title !== 'string' ||
            data.title.trim() === ''
        ) {
            return 'Title không được để trống!';
        }
    }

    if (
        data.completed !== undefined &&
        typeof data.completed !== 'boolean'
    ) {
        return 'Completed phải là boolean!';
    }

    if (
        data.priority !== undefined &&
        !['low', 'medium', 'high'].includes(data.priority)
    ) {
        return 'Priority phải là low, medium hoặc high!';
    }

    return null;
}

// Khởi tạo dữ liệu
loadTodos();

// Tạo HTTP Server
const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(
        req.url,
        `http://${req.headers.host || 'localhost'}`
    );

    const pathname = parsedUrl.pathname;

    try {
        // GET /todos
        if (req.method === 'GET' && pathname === '/todos') {
            let result = [...todos];

            const completed = parsedUrl.searchParams.get('completed');

            if (completed !== null) {
                if (!['true', 'false'].includes(completed)) {
                    return response(res, 400, {
                        message: 'Completed phải là true hoặc false!'
                    });
                }

                result = result.filter(
                    todo => todo.completed === (completed === 'true')
                );
            }

            return response(res, 200, {
                total: result.length,
                data: result
            });
        }

        // GET /todos/:id
        if (
            req.method === 'GET' &&
            pathname.startsWith('/todos/')
        ) {
            const idText = pathname.split('/')[2];

            if (!/^[1-9]\d*$/.test(idText || '')) {
                return response(res, 400, {
                    message: 'ID không hợp lệ!'
                });
            }

            const todo = todos.find(t => t.id === Number(idText));

            if (!todo) {
                return response(res, 404, {
                    message: 'Không tìm thấy công việc!'
                });
            }

            return response(res, 200, todo);
        }

        // POST /todos
        if (req.method === 'POST' && pathname === '/todos') {
            const data = await getBody(req);

            const error = validateTodo(data);

            if (error) {
                return response(res, 400, {
                    message: error
                });
            }

            const newTodo = {
                id: nextId++,
                title: data.title.trim(),
                completed: data.completed ?? false,
                priority: data.priority ?? 'medium'
            };

            todos.push(newTodo);

            try {
                saveTodos();
            } catch (error) {
                todos.pop();
                nextId--;
                throw error;
            }

            return response(res, 201, {
                message: 'Thêm công việc thành công!',
                data: newTodo
            });
        }

        // PUT /todos/:id
        if (
            req.method === 'PUT' &&
            pathname.startsWith('/todos/')
        ) {
            const idText = pathname.split('/')[2];

            if (!/^[1-9]\d*$/.test(idText || '')) {
                return response(res, 400, {
                    message: 'ID không hợp lệ!'
                });
            }

            const id = Number(idText);
            const index = todos.findIndex(t => t.id === id);

            if (index === -1) {
                return response(res, 404, {
                    message: 'Không tìm thấy công việc!'
                });
            }

            const data = await getBody(req);
            const error = validateTodo(data, true);

            if (error) {
                return response(res, 400, {
                    message: error
                });
            }

            if (Object.keys(data).length === 0) {
                return response(res, 400, {
                    message: 'Không có dữ liệu cập nhật!'
                });
            }

            const oldTodo = { ...todos[index] };

            todos[index] = {
                ...todos[index],
                ...(data.title !== undefined && {
                    title: data.title.trim()
                }),
                ...(data.completed !== undefined && {
                    completed: data.completed
                }),
                ...(data.priority !== undefined && {
                    priority: data.priority
                })
            };

            try {
                saveTodos();
            } catch (error) {
                todos[index] = oldTodo;
                throw error;
            }

            return response(res, 200, {
                message: 'Cập nhật thành công!',
                data: todos[index]
            });
        }

        // DELETE /todos/:id
        if (
            req.method === 'DELETE' &&
            pathname.startsWith('/todos/')
        ) {
            const idText = pathname.split('/')[2];

            if (!/^[1-9]\d*$/.test(idText || '')) {
                return response(res, 400, {
                    message: 'ID không hợp lệ!'
                });
            }

            const id = Number(idText);
            const index = todos.findIndex(t => t.id === id);

            if (index === -1) {
                return response(res, 404, {
                    message: 'Không tìm thấy công việc!'
                });
            }

            const deleted = todos.splice(index, 1)[0];

            try {
                saveTodos();
            } catch (error) {
                todos.splice(index, 0, deleted);
                throw error;
            }

            return response(res, 200, {
                message: 'Xóa công việc thành công!',
                data: deleted
            });
        }

        // GET /stats
        if (req.method === 'GET' && pathname === '/stats') {
            const total = todos.length;

            const completed = todos.filter(
                t => t.completed === true
            ).length;

            const uncompleted = total - completed;

            return response(res, 200, {
                total,
                completed,
                uncompleted
            });
        }

        // Route không tồn tại
        return response(res, 404, {
            message: 'Route không tồn tại!'
        });

    } catch (error) {
        console.error('Server error:', error.message);

        const status = error.message.includes('JSON') ||
            error.message.includes('1MB')
            ? 400
            : 500;

        return response(res, status, {
            message: error.message || 'Lỗi server!'
        });
    }
});

// Khởi động server
server.listen(3000, () => {
    console.log('================================');
    console.log('TODO REST API SERVER');
    console.log('Server: http://localhost:3000');
    console.log('================================');
});

server.on('error', error => {
    console.error('Lỗi server:', error.message);
});
