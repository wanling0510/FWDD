// register.js 修正版
const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');

module.exports = (db) => {
    router.post('/register', async (req, res) => {
        const { username, password } = req.body;

        try {
            const hashedPassword = await bcrypt.hash(password, 10);
            const sql = 'INSERT INTO users (username, password_hash) VALUES (?, ?)';

            db.query(sql, [username, hashedPassword], (err, result) => {
                if (err) {
                    console.log(err);
                    return res.send('Error registering user');
                } 
                res.redirect('/login?success=1');
            });

        } catch (error) {
            console.log(error);
            res.send('Error hashing password');
        }
    });

    return router;
};