
const http = require('http');
const { URL } = require('url');

const products = [
    { id: 1, name: 'Laptop Dell', price: 15000000, category: 'electronics' },
    { id: 2, name: 'iPhone 15', price: 20000000, category: 'electronics' },
    { id: 3, name: 'Mouse Logitech', price: 500000, category: 'accessories' },
    { id: 4, name: 'Keyboard Gaming', price: 1200000, category: 'accessories' },
    { id: 5, name: 'Headphone Sony', price: 2500000, category: 'electronics' }
];

function response(res, status, data) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8'
    });
    res.end(JSON.stringify(data, null, 2));
}

const server = http.createServer((req, res) => {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    // GET /products
    if (req.method === 'GET' && pathname === '/products') {
        let result = [...products];

        const category = parsedUrl.searchParams.get('category');
        const maxPrice = parsedUrl.searchParams.get('maxPrice');

        if (category !== null) {
            result = result.filter(
                p => p.category.toLowerCase() === category.trim().toLowerCase()
            );
        }

        if (maxPrice !== null) {
            const price = Number(maxPrice);

            if (maxPrice.trim() === '' || !Number.isFinite(price) || price < 0) {
                return response(res, 400, {
                    message: 'MaxPrice không hợp lệ!'
                });
            }

            result = result.filter(p => p.price <= price);
        }

        return response(res, 200, {
            total: result.length,
            data: result
        });
    }

    // GET /products/:id
    if (req.method === 'GET' && pathname.startsWith('/products/')) {
        const idText = pathname.split('/')[2];

        if (!/^[1-9]\d*$/.test(idText || '')) {
            return response(res, 400, {
                message: 'ID không hợp lệ!'
            });
        }

        const id = Number(idText);
        const product = products.find(p => p.id === id);

        if (!product) {
            return response(res, 404, {
                message: 'Không tìm thấy sản phẩm!'
            });
        }

        return response(res, 200, product);
    }

    // GET /stats
    if (req.method === 'GET' && pathname === '/stats') {
        const totalProducts = products.length;

        const totalValue = products.reduce(
            (sum, product) => sum + product.price, 0
        );

        const averagePrice = totalProducts
            ? totalValue / totalProducts
            : 0;

        return response(res, 200, {
            totalProducts,
            totalValue,
            averagePrice
        });
    }

    // Route không tồn tại
    response(res, 404, {
        message: 'Route không tồn tại!'
    });
});

server.listen(3000, () => {
    console.log('================================');
    console.log('PRODUCT SERVER');
    console.log('Server: http://localhost:3000');
    console.log('================================');
});

server.on('error', error => {
    console.error('Lỗi server:', error.message);
});
