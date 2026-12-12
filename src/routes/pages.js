const path = require('node:path');
const express = require('express');

function createPagesRouter(isAuthenticated) {
    const router = express.Router();

    router.use((req, res, next) => {
        if (['/import.html', '/admin.html'].includes(req.path) && !isAuthenticated(req)) return res.redirect('/login');
        next();
    });
    router.use(express.static(path.join(__dirname, '..', 'public')));

    router.get('/game/:id', (req, res) => {
        res.sendFile(path.join(__dirname, '..', 'public', 'game/game.html'));
    });
    router.get('/import', (req, res) => {
        if (!isAuthenticated(req)) return res.redirect('/login');
        res.sendFile(path.join(__dirname, '..', 'public', 'import/import.html'));
    });
    router.get('/admin', (req, res) => {
        res.redirect(isAuthenticated(req) ? '/import' : 'login/login');
    });
    router.get('/login', (req, res) => {
        if (isAuthenticated(req)) return res.redirect('/import');
        res.sendFile(path.join(__dirname, '..', 'public', 'login/login.html'));
    });

    return router;
}

module.exports = { createPagesRouter };
