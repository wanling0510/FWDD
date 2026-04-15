-- =========================
-- DATABASE
-- =========================
CREATE DATABASE IF NOT EXISTS pydraw_db;
USE pydraw_db;

-- =========================
-- USERS
-- =========================
CREATE TABLE users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL,
    password_hash VARCHAR(255) NOT NULL
);

-- =========================
-- GAME SESSIONS
-- =========================
CREATE TABLE game_sessions (
    session_id INT AUTO_INCREMENT PRIMARY KEY,
    host_user_id INT NOT NULL,
    room_code CHAR(6) NOT NULL UNIQUE,
    status ENUM('Waiting','Started','Ended') DEFAULT 'Waiting',
    total_rounds INT DEFAULT 20,
    must_answer_every_4_rounds BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    started_at DATETIME NULL,
    ended_at DATETIME NULL,
    FOREIGN KEY (host_user_id) REFERENCES users(user_id)
);

ALTER TABLE game_sessions
DROP COLUMN total_rounds;

ALTER TABLE game_sessions
DROP COLUMN must_answer_every_4_rounds;

ALTER TABLE game_sessions ADD COLUMN is_answering_time TINYINT(1) DEFAULT 0;

-- =========================
-- SESSION PLAYER
-- =========================
CREATE TABLE session_player (
    player_id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    user_id INT NOT NULL,
    join_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    coins_balance INT DEFAULT 0,
    points_balance INT DEFAULT 0,
    FOREIGN KEY (session_id) REFERENCES game_sessions(session_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

ALTER TABLE session_player
ADD player_name varchar(255) NOT NULL;

-- =========================
-- QUESTIONS
-- =========================
CREATE TABLE question (
    question_id INT AUTO_INCREMENT PRIMARY KEY,
    question_text TEXT NOT NULL,
    correct_answer VARCHAR(255) NOT NULL,
    base_difficulty ENUM('Easy','Medium','Hard') NOT NULL
);

DROP TABLE question;

-- =========================
-- QUESTION EVENT (trigger)
-- =========================
CREATE TABLE question_event (
    event_id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    triggered_by_host_id INT NOT NULL,
    event_no INT NOT NULL,
    triggered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES game_sessions(session_id),
    FOREIGN KEY (triggered_by_host_id) REFERENCES users(user_id)
);

DROP TABLE question_event;

-- =========================
-- QUESTION ATTEMPT
-- =========================
CREATE TABLE question_attempt (
    attempt_id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    session_player_id INT NOT NULL,
    question_id INT NOT NULL,
    assigned_difficulty ENUM('Easy','Medium','Hard') NOT NULL,
    is_correct BOOLEAN NOT NULL,
    coins_delta INT NOT NULL,
    points_delta INT NOT NULL,
    penalty_draw_total INT DEFAULT 0,
    attempted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES question_event(event_id),
    FOREIGN KEY (session_player_id) REFERENCES session_player(player_id),
    FOREIGN KEY (question_id) REFERENCES question(question_id)
);

ALTER TABLE question_attempt
DROP COLUMN penalty_draw_total;

DROP TABLE question_attempt;


-- =========================
-- SKILL CARD
-- =========================
CREATE TABLE skill_card (
    skill_card_id INT AUTO_INCREMENT PRIMARY KEY,
    card_name ENUM('Draw2','Draw4','4in1','Skip') NOT NULL,
    color ENUM('Red','Green','Blue','Yellow','None') NOT NULL,
    cost_coins INT NOT NULL
);

ALTER TABLE skill_card 
ADD COLUMN card_code VARCHAR(10);

-- 1. 红色 Red (R01-R04) - 只有 Draw2 和 Skip
INSERT INTO skill_card (card_code, card_name, color, cost_coins) VALUES 
('R01', 'Draw2', 'Red', 10), ('R02', 'Draw2', 'Red', 10),
('R03', 'Skip', 'Red', 5), ('R04', 'Skip', 'Red', 5);

-- 2. 蓝色 Blue (B01-B04)
INSERT INTO skill_card (card_code, card_name, color, cost_coins) VALUES 
('B01', 'Draw2', 'Blue', 10), ('B02', 'Draw2', 'Blue', 10),
('B03', 'Skip', 'Blue', 5), ('B04', 'Skip', 'Blue', 5);

-- 3. 绿色 Green (G01-G04)
INSERT INTO skill_card (card_code, card_name, color, cost_coins) VALUES 
('G01', 'Draw2', 'Green', 10), ('G02', 'Draw2', 'Green', 10),
('G03', 'Skip', 'Green', 5), ('G04', 'Skip', 'Green', 5);

-- 4. 黄色 Yellow (Y01-Y04)
INSERT INTO skill_card (card_code, card_name, color, cost_coins) VALUES 
('Y01', 'Draw2', 'Yellow', 10), ('Y02', 'Draw2', 'Yellow', 10),
('Y03', 'Skip', 'Yellow', 5), ('Y04', 'Skip', 'Yellow', 5);

-- 5. 强力牌 Draw4 / 4in1 (W01-W02) - 独立出来，不属于任何颜色
INSERT INTO skill_card (card_code, card_name, color, cost_coins) VALUES 
('W01', 'Draw4', 'None', 15), 
('W02', 'Draw4', 'None', 15);

-- =========================
-- STORE PURCHASE
-- =========================
CREATE TABLE store_purchase (
    purchase_id INT AUTO_INCREMENT PRIMARY KEY,
    player_id INT NOT NULL,
    skill_card_id INT NOT NULL,
    quantity INT NOT NULL,
    total_cost INT NOT NULL,
    purchased_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (player_id) REFERENCES session_player(player_id),
    FOREIGN KEY (skill_card_id) REFERENCES skill_card(skill_card_id)
);

-- =========================
-- SESSION SKILL STOCK
-- =========================
CREATE TABLE session_skill_stock (
    stock_id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    skill_card_id INT NOT NULL,
    qty_total INT NOT NULL,
    qty_available INT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES game_sessions(session_id),
    FOREIGN KEY (skill_card_id) REFERENCES skill_card(skill_card_id)
);

-- =========================
-- SESSION RESULT
-- =========================
CREATE TABLE session_result (
    result_id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT UNIQUE NOT NULL,
    winner_session_player_id INT NOT NULL,
    winner_points INT NOT NULL,
    recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES game_sessions(session_id),
    FOREIGN KEY (winner_session_player_id) REFERENCES session_player(player_id)
);

CREATE TABLE question (
    question_id INT AUTO_INCREMENT PRIMARY KEY,
    question_text TEXT,
    question_code TEXT,
    option_a VARCHAR(255),
    option_b VARCHAR(255),
    option_c VARCHAR(255),
    option_d VARCHAR(255),
    correct_answer CHAR(1),
    explanation TEXT,
    difficulty ENUM('Easy','Medium','Hard')
);

CREATE TABLE question_attempt (
    attempt_id INT AUTO_INCREMENT PRIMARY KEY,
    player_id INT,
    question_id INT,
    selected_answer CHAR(1),
    is_correct BOOLEAN,
    assigned_difficulty ENUM('Easy','Medium','Hard'),
    coins_delta INT,
    points_delta INT,
    attempted_at DATETIME,
    UNIQUE (player_id, question_id),
    FOREIGN KEY (question_id) REFERENCES question(question_id),
    FOREIGN KEY (player_id) REFERENCES session_player(player_id)
);

INSERT INTO question 
(question_text, question_code, option_a, option_b, option_c, option_d, correct_answer, explanation, difficulty)
VALUES

-- Q1
('What is the output?',
'num = 5
if num > 0:
    print("Positive")',
'Positive','Negative','0','Error',
'A',
'num > 0 is true, so it prints "Positive".',
'Easy'),

-- Q2
('What is the output?',
'num = -1
if num > 0:
    print("Positive")
else:
    print("Negative")',
'Positive','Negative','0','Error',
'B',
'num is -1, so condition is false, else runs.',
'Easy'),

-- Q3
('What is the output?',
'num = 0
if num:
    print("True")
else:
    print("False")',
'True','False','0','Error',
'B',
'0 is treated as False in Python.',
'Easy'),

-- Q4
('What is the output?',
'x = 3
if x == 3:
    print("Yes")',
'Yes','No','3','Error',
'A',
'x equals 3 so condition is true.',
'Easy'),

-- Q5
('What is the output?',
'x = 4
if x != 4:
    print("Yes")
else:
    print("No")',
'Yes','No','4','Error',
'B',
'x equals 4 so != is false.',
'Easy'),

-- Q6
('What is the output?',
'x = 2
if x > 1 and x < 5:
    print("Valid")',
'Valid','Invalid','2','Error',
'A',
'Both conditions are true.',
'Easy'),

-- Q7
('What is the output?',
'x = 10
if x < 5 or x > 8:
    print("Yes")',
'Yes','No','10','Error',
'A',
'x > 8 is true.',
'Easy'),

-- Q8
('What is the output?',
'x = 5
if x > 10:
    print("A")
elif x > 3:
    print("B")',
'A','B','5','Error',
'B',
'First condition false, second true.',
'Easy'),

-- Q9
('What is the output?',
'x = 1
if x == 1:
    print("One")
else:
    print("Other")',
'One','Other','1','Error',
'A',
'x == 1 is true.',
'Easy'),

-- Q10
('What is the output?',
'x = -2
if x > 0:
    print("Positive")
elif x == 0:
    print("Zero")
else:
    print("Negative")',
'Positive','Zero','Negative','Error',
'C',
'x is negative so else runs.',
'Easy'),

-- Q11
('What is the output?',
'if True:
    print("Hello")',
'Hello','Nothing','True','Error',
'A',
'Condition always true.',
'Easy'),

-- Q12
('What is the output?',
'if False:
    print("Hello")
else:
    print("Bye")',
'Hello','Bye','Nothing','Error',
'B',
'False condition so else runs.',
'Easy'),

-- Q13
('What is the output?',
'x = 3
if x > 1:
    if x < 5:
        print("Inside")',
'Inside','Outside','3','Error',
'A',
'Both conditions true.',
'Easy'),

-- Q14
('What is the output?',
'x = 3
if x > 5:
    print("A")
elif x > 2:
    print("B")
else:
    print("C")',
'A','B','C','Error',
'B',
'Second condition true.',
'Easy'),

-- Q15
('What is the output?',
'x = 0
if not x:
    print("Zero")',
'Zero','0','False','Error',
'A',
'not 0 is True.',
'Easy'),

-- Q16
('What is the output?',
'x = 2
if x == 2:
    print("Two")
    print("Done")',
'Two','Done','Two Done','Error',
'C',
'Both prints execute.',
'Easy'),

-- Q17
('What is the output?',
'x = 5
if x > 2:
    print("A")
if x > 4:
    print("B")',
'A','B','A B','Error',
'C',
'Both conditions are true.',
'Easy'),

-- Q18
('What is the output?',
'x = 3
if x < 2:
    print("A")
elif x < 4:
    print("B")
elif x < 6:
    print("C")',
'A','B','C','Error',
'B',
'First false, second true.',
'Easy'),

-- Q19
('What is the output?',
'x = 1
if x:
    print("True")
elif not x:
    print("False")',
'True','False','1','Error',
'A',
'x is truthy.',
'Easy'),

-- Q20
('What is the output?',
'x = -1
if x:
    print("Non-zero")
else:
    print("Zero")',
'Non-zero','Zero','-1','Error',
'A',
'Any non-zero number is True.',
'Easy');

INSERT INTO question 
(question_text, question_code, option_a, option_b, option_c, option_d, correct_answer, explanation, difficulty)
VALUES

-- M1
('What is the output?',
'x = 0
if x > 0:
    print("Positive")
elif x >= 0:
    print("Zero or Positive")
else:
    print("Negative")',
'Positive','Zero or Positive','Negative','Error',
'B',
'x >= 0 is true when x = 0.',
'Medium'),

-- M2
('What is the output?',
'x = 5
if x > 3:
    if x < 10:
        print("A")',
'A','B','Nothing','Error',
'A',
'Both conditions are true.',
'Medium'),

-- M3
('What is the output?',
'x = 3
if x > 5:
    print("A")
elif x > 2:
    print("B")
elif x > 1:
    print("C")',
'A','B','C','Error',
'B',
'elif stops after first true condition.',
'Medium'),

-- M4
('What is the output?',
'x = 0
if not x:
    print("A")',
'A','B','0','Error',
'A',
'not 0 is True.',
'Medium'),

-- M5
('What is the output?',
'x = 2
if x == 2:
    print("A")
if x == 3:
    print("B")',
'A','B','A B','Nothing',
'A',
'Only first condition true.',
'Medium'),

-- M6
('What is the output?',
'x = 2
if x > 1 and x < 3:
    print("Yes")',
'Yes','No','2','Error',
'A',
'Both conditions true.',
'Medium'),

-- M7
('What is the output?',
'x = 2
if x > 3 or x == 2:
    print("Yes")',
'Yes','No','2','Error',
'A',
'Second condition true.',
'Medium'),

-- M8
('What is the output?',
'x = 5
if x > 3:
    print("A")
elif x > 4:
    print("B")',
'A','B','A B','Error',
'A',
'elif is skipped if first condition is true.',
'Medium'),

-- M9
('What is the output?',
'x = 1
if x:
    print("A")
else:
    print("B")',
'A','B','1','Error',
'A',
'1 is truthy.',
'Medium'),

-- M10
('What is the output?',
'x = ""
if x:
    print("A")
else:
    print("B")',
'A','B','""','Error',
'B',
'Empty string is False.',
'Medium'),

-- M11
('What is the output?',
'x = 3
if x > 2:
    if x < 5:
        print("A")
    else:
        print("B")',
'A','B','Nothing','Error',
'A',
'Nested condition true.',
'Medium'),

-- M12
('What is the output?',
'x = 5
if x > 10:
    print("A")
elif x > 3:
    print("B")
else:
    print("C")',
'A','B','C','Error',
'B',
'Second condition true.',
'Medium'),

-- M13
('What is the output?',
'x = None
if x:
    print("A")
else:
    print("B")',
'A','B','None','Error',
'B',
'None is False.',
'Medium'),

-- M14
('What is the output?',
'x = 3
if x > 1:
    print("A")
    if x > 2:
        print("B")',
'A','B','A B','Error',
'C',
'Both conditions execute.',
'Medium'),

-- M15
('What is the output?',
'x = 2
if x == 2:
    print("A")
elif x == 2:
    print("B")',
'A','B','A B','Error',
'A',
'elif is skipped.',
'Medium'),

-- M16
('What is the output?',
'x = 4
if x > 2:
    print("A")
if x < 5:
    print("B")',
'A','B','A B','Error',
'C',
'Both if statements run.',
'Medium'),

-- M17
('What is the output?',
'x = -1
if x:
    print("A")
else:
    print("B")',
'A','B','-1','Error',
'A',
'Non-zero is True.',
'Medium'),

-- M18
('What is the output?',
'x = 0
if x == False:
    print("A")',
'A','B','0','Error',
'A',
'0 == False is True.',
'Medium'),

-- M19
('What is the output?',
'x = 3
if x > 1 and x < 5:
    print("A")
else:
    print("B")',
'A','B','3','Error',
'A',
'Condition is true.',
'Medium'),

-- M20
('What is the output?',
'x = 3
if x > 5:
    print("A")
elif x > 2:
    print("B")
else:
    print("C")',
'A','B','C','Error',
'B',
'Second condition true.',
'Medium');

INSERT INTO question 
(question_text, question_code, option_a, option_b, option_c, option_d, correct_answer, explanation, difficulty)
VALUES

-- H1
('What is the output?',
'x = 0
if x == False:
    print("A")',
'A','B','0','Error',
'A',
'0 == False is True.',
'Hard'),

-- H2
('What is the output?',
'x = []
if x:
    print("A")
else:
    print("B")',
'A','B','[]','Error',
'B',
'Empty list is False.',
'Hard'),

-- H3
('What is the output?',
'x = [1]
if x:
    print("A")',
'A','B','[1]','Error',
'A',
'Non-empty list is True.',
'Hard'),

-- H4
('What is the output?',
'x = 0
if x or True:
    print("A")',
'A','B','0','Error',
'A',
'True makes condition true.',
'Hard'),

-- H5
('What is the output?',
'x = 0
if x and True:
    print("A")
else:
    print("B")',
'A','B','0','Error',
'B',
'0 and True is False.',
'Hard'),

-- H6
('What is the output?',
'x = None
if x == False:
    print("A")
else:
    print("B")',
'A','B','None','Error',
'B',
'None != False.',
'Hard'),

-- H7
('What is the output?',
'x = 1
if x == True:
    print("A")',
'A','B','1','Error',
'A',
'1 == True is True.',
'Hard'),

-- H8
('What is the output?',
'x = 2
if x == True:
    print("A")
else:
    print("B")',
'A','B','2','Error',
'B',
'2 != True.',
'Hard'),

-- H9
('What is the output?',
'x = ""
if not x:
    print("A")',
'A','B','""','Error',
'A',
'Empty string is False.',
'Hard'),

-- H10
('What is the output?',
'x = "0"
if x:
    print("A")',
'A','B','0','Error',
'A',
'Non-empty string is True.',
'Hard'),

-- H11
('What is the output?',
'x = 0
if x == 0 and not x:
    print("A")',
'A','B','0','Error',
'A',
'Both conditions true.',
'Hard'),

-- H12
('What is the output?',
'x = 3
if x > 2 and (x < 5 or x > 10):
    print("A")',
'A','B','3','Error',
'A',
'Condition inside bracket true.',
'Hard'),

-- H13
('What is the output?',
'x = 3
if (x > 5 and x < 10) or x == 3:
    print("A")',
'A','B','3','Error',
'A',
'Second condition true.',
'Hard'),

-- H14
('What is the output?',
'x = False
if not x:
    print("A")',
'A','B','False','Error',
'A',
'not False is True.',
'Hard'),

-- H15
('What is the output?',
'x = 0
if not (x > 0):
    print("A")',
'A','B','0','Error',
'A',
'x > 0 is False, so not False is True.',
'Hard'),

-- H16
('What is the output?',
'x = 5
if x > 3:
    if x > 10:
        print("A")
    else:
        print("B")',
'A','B','5','Error',
'B',
'Inner else runs.',
'Hard'),

-- H17
('What is the output?',
'x = 5
if x > 10:
    print("A")
elif x > 3:
    if x < 10:
        print("B")',
'A','B','Nothing','Error',
'B',
'Nested condition true.',
'Hard'),

-- H18
('What is the output?',
'x = 1
if x and not False:
    print("A")',
'A','B','1','Error',
'A',
'Both true.',
'Hard'),

-- H19
('What is the output?',
'x = 0
if x or False:
    print("A")
else:
    print("B")',
'A','B','0','Error',
'B',
'Both false.',
'Hard'),

-- H20
('What is the output?',
'x = None
if not x:
    print("A")',
'A','B','None','Error',
'A',
'None is False.',
'Hard');