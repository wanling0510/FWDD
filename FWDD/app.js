const express = require('express');
const mysql = require('mysql2');
const session = require('express-session');
const http = require('http'); // 新增
const { Server } = require('socket.io'); // 新增

const app = express();
const server = http.createServer(app); // 新增
const io = new Server(server); // 新增

app.use(express.static('public'));

// ✅ DATABASE CONNECTION
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'abc123',
    database: 'pydraw_db'
});

db.connect((err) => {
    if (err) {
        console.error('Database connection failed:', err);
    } else {
        console.log('Connected to MySQL 🎉');
    }
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: 'mysecretkey',
    resave: false,
    saveUninitialized: true
}));

// --- SOCKET.IO 逻辑 (新增部分) ---
io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // 允许 Host 或 Player 加入特定的房间
    socket.on('joinRoom', (roomCode) => {
        socket.join(roomCode);
        console.log(`Socket ${socket.id} joined room: ${roomCode}`);
    });

    // 监听 Host 发出的开始答题信号
    socket.on('startRound', (data) => {
        // data 包含 { roomCode, isAnswering }
        // 广播给房间内的所有人（主要是学生端）
        io.to(data.roomCode).emit('receiveQuestion', {
            isAnswering: data.isAnswering
        });
        console.log(`Room ${data.roomCode} answering status: ${data.isAnswering}`);
    });

    socket.on('disconnect', () => {
        console.log('User disconnected');
    });
});

app.set('view engine', 'pug');

// ✅ AUTH ROUTES
const registerRoute = require('./routes/register')(db);
app.use('/', registerRoute);

const loginRoute = require('./routes/login')(db);
app.use('/', loginRoute);

// ✅ MAIN PAGES
app.get('/', (req, res) => {
    res.render('main');
});

app.get('/login', (req, res) => {
    res.render('login', { title: 'Login', action: '/login' });
});

app.get('/register', (req, res) => {
    res.render('register', { title: 'Registration', action: '/register' });
});

app.get('/dashboard', (req, res) => {
    if (!req.session.user) return res.send('Please login first ❌');
    res.send(`Welcome ${req.session.user.username} 🎉`);
});

app.get('/session-entry', (req, res) => {
    if (!req.session.user) {
        return res.redirect('/login');
    }
    res.render('sessionEntry'); 
});

app.get('/api/lobby-players/:code', (req, res) => {
    const roomCode = req.params.code;
    const sqlSession = "SELECT status, host_user_id, session_id FROM game_sessions WHERE room_code = ?";
    
    db.query(sqlSession, [roomCode], (err, sessionRes) => {
        if (err || sessionRes.length === 0) return res.json({ players: [], sessionStatus: 'Finished' });

        const sessionStatus = sessionRes[0].status;
        const hostId = sessionRes[0].host_user_id;
        const sessionId = sessionRes[0].session_id;

        const sqlPlayers = "SELECT player_name FROM session_player WHERE session_id = ? AND user_id != ?";
        
        db.query(sqlPlayers, [sessionId, hostId], (err, players) => {
            if (err) return res.json({ players: [], sessionStatus });

            res.json({ 
                players: players, 
                sessionStatus: sessionStatus 
            });
        });
    });
});

// --- PAYDRAW SESSION LOGIC ---

app.post('/create-session', (req, res) => {
    const { playerName } = req.body;
    
    if (!req.session.user || !req.session.user.id) {
        return res.status(401).send("Please login first ❌");
    }

    const hostUserId = req.session.user.id; 
    const roomCode = Math.floor(100000 + Math.random() * 900000).toString();

    const sqlSession = `INSERT INTO game_sessions 
        (host_user_id, room_code, status, is_answering_time) 
        VALUES (?, ?, 'Waiting', 0)`; 
    
    db.query(sqlSession, [hostUserId, roomCode], (err, sessionResult) => {
        if (err) {
            console.error("❌ SQL Error (game_sessions):", err.message);
            return res.status(500).send("Database Error: " + err.message);
        }

        const sessionId = sessionResult.insertId; 

        const sqlPlayer = `INSERT INTO session_player 
            (session_id, user_id, player_name, join_time, coins_balance, points_balance) 
            VALUES (?, ?, ?, NOW(), 0, 0)`;
        
        db.query(sqlPlayer, [sessionId, hostUserId, playerName], (err) => {
            if (err) return res.status(500).send("Player Table Error: " + err.message);
            res.redirect(`/lobby/${roomCode}`);
        });
    });
});

app.post('/join-session', (req, res) => {
    const { roomCode, playerName } = req.body;
    if (!req.session.user) return res.redirect('/login');
    const currentUserId = req.session.user.id;

    const findSession = 'SELECT session_id FROM game_sessions WHERE room_code = ? AND status = "Waiting"';
    
    db.query(findSession, [roomCode], (err, results) => {
        if (err) return res.status(500).send("Database Error");
        if (results.length === 0) return res.send("Invalid room code or game already started! ❌");

        const sessionId = results[0].session_id;
        const queryJoin = `INSERT INTO session_player 
            (session_id, user_id, player_name, join_time, coins_balance, points_balance) 
            VALUES (?, ?, ?, NOW(), 0, 0)`;
        
        db.query(queryJoin, [sessionId, currentUserId, playerName], (err) => {
            if (err) return res.status(500).send("Error joining session players table");
            res.redirect(`/lobby/${roomCode}`);
        });
    });
});

app.get('/lobby/:code', (req, res) => {
    const roomCode = req.params.code;
    const sqlSession = 'SELECT session_id, host_user_id, status FROM game_sessions WHERE room_code = ?';
    
    db.query(sqlSession, [roomCode], (err, sessionResults) => {
        if (err || sessionResults.length === 0) return res.send("Session not found");
        
        const session = sessionResults[0];
        const hostId = session.host_user_id;

        const sqlPlayers = `
            SELECT sp.player_name, sp.user_id 
            FROM session_player sp
            WHERE sp.session_id = ?`;
        
        db.query(sqlPlayers, [session.session_id], (err, players) => {
            if (err) return res.send("Error loading players");

            const hostPlayer = players.find(p => p.user_id === hostId);
            const otherPlayers = players.filter(p => p.user_id !== hostId);
            const isHost = req.session.user && Number(req.session.user.id) === Number(hostId);

            res.render('lobby', { 
                roomCode, 
                host: hostPlayer, 
                players: otherPlayers,
                isHost: isHost 
            });
        });
    });
});

app.post('/start-game', (req, res) => {
    const { roomCode } = req.body;
    
    // update game session status
    const sqlUpdate = "UPDATE game_sessions SET status = 'Started', started_at = NOW() WHERE room_code = ?";
    db.query(sqlUpdate, [roomCode], (err) => {
        if (err) return res.send("Error starting game");

        // initializing game skill cards
        const sqlInitStock = `
            INSERT INTO session_skill_stock (session_id, skill_card_id, qty_total, qty_available)
            SELECT gs.session_id, sk.skill_card_id, 1, 1 
            FROM skill_card sk, game_sessions gs 
            WHERE gs.room_code = ?`;
            
        db.query(sqlInitStock, [roomCode], (stockErr) => {
            if (stockErr) console.error("Stock Init Error:", stockErr);
            res.redirect(`/host-page/${roomCode}`); 
        });
    });
});

app.get('/host-page/:code', (req, res) => {
    const roomCode = req.params.code;
    const sql = `
        SELECT sp.player_name, gs.session_id, gs.is_answering_time
        FROM session_player sp
        JOIN game_sessions gs ON sp.session_id = gs.session_id
        WHERE gs.room_code = ? AND gs.host_user_id = sp.user_id`;

    db.query(sql, [roomCode], (err, results) => {
        if (err || results.length === 0) return res.send("Host not found");
        res.render('hostPage', { 
            roomCode, 
            hostName: results[0].player_name,
            isAnswering: results[0].is_answering_time // Pass this to show/hide buttons
        });
    });
});

app.get('/user-starting-page/:code', (req, res) => {
    const roomCode = req.params.code;
    res.render('userStartingPage', { roomCode });
});

app.get('/api/check-session-status/:code', (req, res) => {
    const sql = 'SELECT status, is_answering_time FROM game_sessions WHERE room_code = ?';
    db.query(sql, [req.params.code], (err, results) => {
        if (err || results.length === 0) return res.status(404).json({ error: "Not found" });
        res.json(results[0]);
    });
});

// --- 路由 1: 扫描页面 (带房间号) ---
app.get('/scan-qr/:code', (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    
    const roomCode = req.params.code;
    const userId = req.session.user.id;

    // ✅ 新增：查询该玩家在当前 Session 的实时余额
    const sql = `
        SELECT sp.coins_balance, sp.points_balance 
        FROM session_player sp
        JOIN game_sessions gs ON sp.session_id = gs.session_id
        WHERE gs.room_code = ? AND sp.user_id = ?
        LIMIT 1`;

    db.query(sql, [roomCode, userId], (err, results) => {
        if (err) {
            console.error("Error fetching player balance:", err);
            // 如果报错，给予默认值 0
            return res.render('scanQR', { 
                roomCode, 
                userId, 
                coins_balance: 0, 
                points_balance: 0 
            });
        }

        // 获取查询到的余额，如果没查到则默认为 0
        const coins = results.length > 0 ? results[0].coins_balance : 0;
        const points = results.length > 0 ? results[0].points_balance : 0;

        // ✅ 将数据传给 Pug 模板
        res.render('scanQR', { 
            roomCode: roomCode,
            userId: userId,
            coins_balance: coins,
            points_balance: points
        });
    });
});

// --- 路由 2: 答题页面 (带房间号) ---
app.get('/play-quiz/:code', (req, res) => {
    const roomCode = req.params.code;

    // ✅ SQL 逻辑：根据你的图片，表名是 'question'，主键是 'question_id'
    // 使用 ORDER BY RAND() 随机获取一行数据
    const sql = "SELECT * FROM question ORDER BY RAND() LIMIT 1";

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Database error:", err);
            return res.status(500).send("Database Error");
        }

        if (results.length === 0) {
            return res.send("No questions found in the database. ❌");
        }

        const selectedQuestion = results[0];

        // ✅ 将 roomCode 和 question 数据渲染到页面
        res.render('answerQuestion', { 
            roomCode: roomCode, 
            question: selectedQuestion 
        });
    });
});

// --- 路由 3: 处理 Host 切换状态的 API ---
app.post('/api/toggle-question-time', (req, res) => {
    const { roomCode, isAnswering } = req.body;
    
    // 更新数据库状态
    const sql = "UPDATE game_sessions SET is_answering_time = ? WHERE room_code = ?";
    db.query(sql, [isAnswering, roomCode], (err) => {
        if (err) return res.status(500).json({ success: false });

        // ✅ 通过 Socket 广播给所有在房间里的人 (包括在 scanQR 页面的学生)
        io.to(roomCode).emit('receiveQuestion', {
            isAnswering: isAnswering
        });

        res.json({ success: true });
    });
});

app.post('/api/submit-answer', (req, res) => {
    if (!req.session.user) return res.status(401).json({ success: false });

    const { questionId, selectedAnswer, roomCode } = req.body;
    const userId = req.session.user.id;

    // fetch question and player info
    const sqlGetInfo = `
        SELECT q.correct_answer, q.difficulty, q.explanation, sp.player_id 
        FROM question q
        CROSS JOIN session_player sp
        JOIN game_sessions gs ON sp.session_id = gs.session_id
        WHERE q.question_id = ? AND sp.user_id = ? AND gs.room_code = ?`;

    db.query(sqlGetInfo, [questionId, userId, roomCode], (err, results) => {
        if (err || results.length === 0) {
            console.error("❌ Mismatch Error:", err || "No player found in session");
            return res.status(404).json({ success: false, msg: "Session or Player mismatch" });
        }

        const { correct_answer, difficulty, explanation, player_id } = results[0];
        // determine correctness and rewards
        const isCorrect = (selectedAnswer === correct_answer) ? 1 : 0;
        
        const coinsDelta = isCorrect ? 5 : 0;
        const pointsDelta = isCorrect ? 10 : -10;

        // database transaction
        db.beginTransaction((tErr) => {
            // insert attempt record
            const sqlInsert = `INSERT INTO question_attempt 
                (player_id, question_id, selected_answer, is_correct, assigned_difficulty, coins_delta, points_delta, attempted_at) 
                VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`;

            db.query(sqlInsert, [player_id, questionId, selectedAnswer, isCorrect, difficulty, coinsDelta, pointsDelta], (insErr) => {
                if (insErr) {
                    return db.rollback(() => {
                        console.error("❌ Insert Attempt Error:", insErr);
                        res.status(500).json({ success: false });
                    });
                }

                // update player balance
                const sqlUpdate = `UPDATE session_player SET coins_balance = coins_balance + ?, points_balance = points_balance + ? WHERE player_id = ?`;
                
                db.query(sqlUpdate, [coinsDelta, pointsDelta, player_id], (updErr) => {
                    if (updErr) {
                        return db.rollback(() => {
                            console.error("❌ Update Balance Error:", updErr);
                            res.status(500).json({ success: false });
                        });
                    }

                    // commit transaction
                    db.commit((cErr) => {
                        if (cErr) return db.rollback(() => res.json({ success: false }));

                        // real time balance update (socket io)
                        db.query("SELECT coins_balance, points_balance FROM session_player WHERE player_id = ?", [player_id], (balErr, balRes) => {
                            if (!balErr && balRes.length > 0) {
                                io.to(roomCode).emit('balanceUpdate', {
                                    userId: userId, 
                                    newCoins: balRes[0].coins_balance,
                                    newPoints: balRes[0].points_balance
                                });
                            }
                        });

                        // send repond back to frontend
                        res.json({ 
                            success: true, 
                            isCorrect: !!isCorrect, 
                            correctAnswer: correct_answer, 
                            explanation: explanation 
                        });
                    });
                });
            });
        });
    });
});

// --- store logic ---

app.get('/store/:code', (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const roomCode = req.params.code;
    const userId = req.session.user.id;

    const sql = `
        SELECT sk.*, sss.qty_available 
        FROM skill_card sk
        JOIN session_skill_stock sss ON sk.skill_card_id = sss.skill_card_id
        JOIN game_sessions gs ON sss.session_id = gs.session_id
        WHERE gs.room_code = ? AND sss.qty_available > 0`;

    db.query(sql, [roomCode], (err, cards) => {
        if (err) return res.send("Error loading store");
        
        // grouping card logic
        const groupedCards = {
            Red: [], Blue: [], Green: [], Yellow: [], Draw4: []
        };

        cards.forEach(card => {
            if (card.card_name.toLowerCase().includes('draw4') || card.card_name === 'Draw 4') {
                groupedCards.Draw4.push(card);
            } else if (groupedCards[card.color]) {
                groupedCards[card.color].push(card);
            }
        });

        const sqlBal = `SELECT coins_balance FROM session_player sp 
                        JOIN game_sessions gs ON sp.session_id = gs.session_id 
                        WHERE gs.room_code = ? AND sp.user_id = ?`;
        
        db.query(sqlBal, [roomCode, userId], (err, balRes) => {
            const coins = balRes.length > 0 ? balRes[0].coins_balance : 0;
            res.render('store', { 
                roomCode, 
                groupedCards, // 传分类后的对象
                userCoins: coins 
            });
        });
    });
});

app.post('/api/purchase', (req, res) => {
    if (!req.session.user) return res.json({ success: false, msg: 'Please login' });
    const { cardId, roomCode } = req.body;
    const userId = req.session.user.id;

    // validate player and balance
    const checkSql = `
        SELECT sp.player_id, sp.coins_balance, gs.session_id, sk.cost_coins, sk.card_code, sk.card_name
        FROM session_player sp
        JOIN game_sessions gs ON sp.session_id = gs.session_id
        JOIN skill_card sk ON sk.skill_card_id = ?
        WHERE gs.room_code = ? AND sp.user_id = ?`;

    db.query(checkSql, [cardId, roomCode, userId], (err, results) => {
        if (err || results.length === 0) return res.json({ success: false, msg: 'Invalid request' });
        const { player_id, coins_balance, session_id, cost_coins, card_code, card_name } = results[0];

        // if not enough coins
        if (coins_balance < cost_coins) return res.json({ success: false, msg: 'Not enough coins!' });

        // transaction handling
        db.beginTransaction((err) => {
            // 1. deduct coins
            db.query("UPDATE session_player SET coins_balance = coins_balance - ? WHERE player_id = ?", [cost_coins, player_id], (err1) => {
                if (err1) return db.rollback(() => res.json({ success: false }));

                // 2. reduce stock
                db.query("UPDATE session_skill_stock SET qty_available = 0 WHERE session_id = ? AND skill_card_id = ?", [session_id, cardId], (err2) => {
                    if (err2) return db.rollback(() => res.json({ success: false }));

                    // 3. record purchase
                    const insSql = "INSERT INTO store_purchase (player_id, skill_card_id, quantity, total_cost, purchased_at) VALUES (?, ?, 1, ?, NOW())";
                    db.query(insSql, [player_id, cardId, cost_coins], (err3, insRes) => {
                        if (err3) return db.rollback(() => res.json({ success: false }));

                        // commit transaction
                        db.commit(() => {
                            // realtime balance update
                            io.to(roomCode).emit('balanceUpdate', { userId, newCoins: coins_balance - cost_coins });
                            res.json({ 
                                success: true, 
                                purchaseId: insRes.insertId,
                                cardCode: card_code,
                                cardName: card_name
                            });
                        });
                    });
                });
            });
        });
    });
});

// 3. 收据页面
app.get('/receipt', (req, res) => {
    const { pid, code, name, room } = req.query;
    res.render('receipt', { 
        purchaseId: pid, 
        cardCode: code, 
        cardName: name, 
        playerName: req.session.user.username,
        roomCode: room
    });
});

app.get('/ranking/:roomCode', (req, res) => {
    const { roomCode } = req.params;

    // 1. 先从 game_sessions 拿到 sessionId 和 hostId
    const sqlSession = 'SELECT session_id, host_user_id FROM game_sessions WHERE room_code = ?';
    
    db.query(sqlSession, [roomCode], (err, sessionRes) => {
        if (err || sessionRes.length === 0) {
            return res.status(404).send("Session not found");
        }

        const sessionId = sessionRes[0].session_id;
        const hostId = sessionRes[0].host_user_id;

        // 2. 获取玩家列表，关键修正：排除 user_id 等于 hostId 的记录
        const sqlPlayers = `
            SELECT player_name, points_balance 
            FROM session_player 
            WHERE session_id = ? AND user_id != ? 
            ORDER BY points_balance DESC`;

        db.query(sqlPlayers, [sessionId, hostId], (err, players) => {
            if (err) return res.status(500).send("Database error");

            res.render('ranking', { 
                roomCode, 
                players 
            });
        });
    });
});

app.get('/api/ranking-data/:roomCode', (req, res) => {
    const { roomCode } = req.params;

    const sqlSession = 'SELECT session_id, host_user_id FROM game_sessions WHERE room_code = ?';
    db.query(sqlSession, [roomCode], (err, sessionRes) => {
        if (err || sessionRes.length === 0) return res.status(404).json({ error: "Not found" });

        const sessionId = sessionRes[0].session_id;
        const hostId = sessionRes[0].host_user_id;

        const sqlPlayers = `
            SELECT player_name, points_balance 
            FROM session_player 
            WHERE session_id = ? AND user_id != ? 
            ORDER BY points_balance DESC`;

        db.query(sqlPlayers, [sessionId, hostId], (err, players) => {
            if (err) return res.status(500).json({ error: "DB error" });
            res.json({ players });
        });
    });
});

app.post('/api/end-game', (req, res) => {
    const { roomCode } = req.body;
    
    // 1. validate active session
    db.query('SELECT session_id, host_user_id FROM game_sessions WHERE room_code = ? AND status != "Ended"', [roomCode], (err, result) => {
        if (err || result.length === 0) return res.status(404).json({ success: false, msg: "Session not active" });
        
        const sessionId = result[0].session_id;
        const hostId = result[0].host_user_id;

        // 2. determine winner(excluding host)
        const sqlWinner = `
            SELECT player_id, points_balance 
            FROM session_player 
            WHERE session_id = ? AND user_id != ? 
            ORDER BY points_balance DESC LIMIT 1`;

        db.query(sqlWinner, [sessionId, hostId], (err, players) => {
            if (err) return res.status(500).json({ success: false });

            const winnerId = players.length > 0 ? players[0].player_id : null;
            const winnerPoints = players.length > 0 ? players[0].points_balance : 0;

            // update game status
            db.query('UPDATE game_sessions SET status = "Ended", ended_at = NOW() WHERE session_id = ?', [sessionId], (updErr) => {
                
                // store final result
                const sqlResult = `
                    INSERT INTO session_result (session_id, winner_session_player_id, winner_points, recorded_at) 
                    VALUES (?, ?, ?, NOW())`;
                
                // real time redirect(socket io)
                db.query(sqlResult, [sessionId, winnerId, winnerPoints], (insErr) => {
                    io.to(roomCode).emit('forceRedirect', { url: `/final-ranking/${roomCode}` });
                    
                    res.json({ success: true });
                });
            });
        });
    });
});

app.get('/final-ranking/:roomCode', (req, res) => {
    const { roomCode } = req.params;
    if (!req.session.user) return res.redirect('/login');
    const currentUserId = req.session.user.id;

    const sql = `
        SELECT sp.player_name, sp.points_balance, sp.user_id, gs.host_user_id
        FROM session_player sp
        JOIN game_sessions gs ON sp.session_id = gs.session_id
        WHERE gs.room_code = ?
        ORDER BY sp.points_balance DESC`;

    db.query(sql, [roomCode], (err, results) => {
        if (err || results.length === 0) return res.send("Session details not found.");

        const hostId = results[0].host_user_id;
        const isHost = currentUserId === hostId;

        const players = results.filter(p => p.user_id !== hostId);

        let myRank = 0;
        let myMessage = "";

        if (isHost) {
            myMessage = "Game Over! You've hosted a great session! 🎤";
        } else {
            const myRankIndex = players.findIndex(p => p.user_id === currentUserId);
            myRank = myRankIndex + 1;

            if(myRank === 1) myMessage = "Unstoppable! You are the champion! 🏆";
            else if(myRank === 2) myMessage = "So close! An amazing performance! 🥈";
            else if(myRank === 3) myMessage = "Fantastic! You've made it to the podium! 🥉";
            else myMessage = "You are doing great! Keep Going!";
        }

        res.render('finalRanking', { 
            roomCode, 
            players, 
            myRank, 
            myMessage,
            isHost
        });
    });
});

server.listen(3000, () => {
    console.log('Server running on port 3000');
});