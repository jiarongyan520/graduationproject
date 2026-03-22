const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// 创建数据库连接
const dbPath = path.join(__dirname, 'grades.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to the SQLite database.');
    // 创建成绩表
    createTables();
  }
});

function createTables() {
  // 创建用户表
  const createUsersTable = `
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT UNIQUE NOT NULL,
      student_name TEXT NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // 创建实验表
  const createExperimentsTable = `
    CREATE TABLE IF NOT EXISTS experiments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL,
      requirements TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // 创建成绩表
  const createGradesTable = `
    CREATE TABLE IF NOT EXISTS grades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      experiment_batch TEXT NOT NULL,
      original_file TEXT NOT NULL,
      graded_file TEXT NOT NULL,
      score INTEGER NOT NULL,
      comment TEXT NOT NULL,
      upload_time DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `;

  // 创建默认管理员
  const createDefaultAdmin = `
    INSERT OR IGNORE INTO users (student_id, student_name, password, role)
    VALUES ('admin', '管理员', 'admin123', 'admin');
  `;

  // 执行创建表和默认管理员
  db.run(createUsersTable, (err) => {
    if (err) {
      console.error('Error creating users table:', err.message);
    } else {
      console.log('Users table created successfully.');
      // 创建实验表
      db.run(createExperimentsTable, (err) => {
        if (err) {
          console.error('Error creating experiments table:', err.message);
        } else {
          console.log('Experiments table created successfully.');
          // 创建成绩表
          db.run(createGradesTable, (err) => {
            if (err) {
              console.error('Error creating grades table:', err.message);
            } else {
              console.log('Grades table created successfully.');
              // 创建默认管理员
              db.run(createDefaultAdmin, (err) => {
                if (err) {
                  console.error('Error creating default admin:', err.message);
                } else {
                  console.log('Default admin created successfully.');
                }
              });
            }
          });
        }
      });
    }
  });
}

module.exports = db;