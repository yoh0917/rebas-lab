const path = require('node:path');
const express = require('express');

function createPagesRouter(isAuthenticated) {
    const router = express.Router();

    router.use((req, res, next) => {
        if (req.path === '/admin.html' && !isAuthenticated(req)) return res.redirect('/login');
        next();
    });
    router.use(express.static(path.join(__dirname, 'public')));

    router.get('/admin', (req, res) => {
        if (!isAuthenticated(req)) return res.redirect('/login');
        res.sendFile(path.join(__dirname, 'public', 'admin.html'));
    });
    router.get('/login', (req, res) => {
        if (isAuthenticated(req)) return res.redirect('/admin');
        res.sendFile(path.join(__dirname, 'public', 'login.html'));
    });

    return router;
}

module.exports = { createPagesRouter };
