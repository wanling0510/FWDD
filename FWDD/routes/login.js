const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');

module.exports = (db) => {
    // SHOW LOGIN PAGE
    router.get('/login', (req, res) => {
        const registered = req.query.success === '1';
        res.render('login', { registered: registered });
    });

    // HANDLE LOGIN
    router.post('/login', (req, res) => {
        const { username, password } = req.body;
        const sql = 'SELECT * FROM users WHERE username = ?';

        db.query(sql, [username], async (err, results) => {
            if (err) return res.send(err);

            if (results.length === 0) {
                return res.send('User not found ❌');
            }

            const user = results[0];
            const match = await bcrypt.compare(password, user.password_hash);

            if (match) {
                // ✅ STORE USER (Simplified object to avoid storing sensitive hashes)
                req.session.user = {
                    id: user.user_id, // Make sure this matches your DB column name (usually user_id)
                    username: user.username
                };
                
                // ✅ REDIRECT to session entry instead of dashboard
                res.redirect('/session-entry');
            } else {
                res.send('Wrong password ❌');
            }
        });
    });

    return router;
};