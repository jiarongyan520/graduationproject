const db = require('../db/init');

/**
 * 用户登录
 * @param {string} studentId - 学号
 * @param {string} password - 密码
 * @returns {Promise<Object|null>} - 用户信息或null
 */
async function login(studentId, password) {
  return new Promise((resolve, reject) => {
    const sql = 'SELECT * FROM users WHERE student_id = ? AND password = ?';
    db.get(sql, [studentId, password], (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

/**
 * 批量导入用户
 * @param {Array<Object>} users - 用户数据数组
 * @returns {Promise<number>} - 成功导入的用户数量
 */
async function batchImportUsers(users) {
  return new Promise((resolve, reject) => {
    let count = 0;
    const sql = `
      INSERT OR REPLACE INTO users (student_id, student_name, password, role)
      VALUES (?, ?, ?, 'student')
    `;

    // 使用事务提高导入效率
    db.run('BEGIN TRANSACTION', (err) => {
      if (err) {
        reject(err);
        return;
      }

      // 执行批量插入
      const stmt = db.prepare(sql);
      let completed = 0;
      
      users.forEach((user, index) => {
        stmt.run([user.student_id, user.student_name, user.password], (err) => {
          if (!err) {
            count++;
          }
          completed++;
          
          // 所有操作完成后，提交事务
          if (completed === users.length) {
            stmt.finalize((err) => {
              if (err) {
                db.run('ROLLBACK', () => {
                  reject(err);
                });
              } else {
                db.run('COMMIT', (err) => {
                  if (err) {
                    reject(err);
                  } else {
                    resolve(count);
                  }
                });
              }
            });
          }
        });
      });
      
      // 处理空数组的情况
      if (users.length === 0) {
        stmt.finalize((err) => {
          if (err) {
            db.run('ROLLBACK', () => {
              reject(err);
            });
          } else {
            db.run('COMMIT', (err) => {
              if (err) {
                reject(err);
              } else {
                resolve(count);
              }
            });
          }
        });
      }
    });
  });
}

/**
 * 修改用户密码
 * @param {number} userId - 用户ID
 * @param {string} newPassword - 新密码
 * @returns {Promise<boolean>} - 是否修改成功
 */
async function changePassword(userId, newPassword) {
  return new Promise((resolve, reject) => {
    const sql = 'UPDATE users SET password = ? WHERE id = ?';
    db.run(sql, [newPassword, userId], (err) => {
      if (err) {
        reject(err);
      } else {
        resolve(true);
      }
    });
  });
}

/**
 * 获取所有用户
 * @returns {Promise<Array<Object>>} - 用户列表
 */
async function getAllUsers() {
  return new Promise((resolve, reject) => {
    const sql = 'SELECT * FROM users ORDER BY role, student_id';
    db.all(sql, [], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

/**
 * 获取单个用户
 * @param {number} userId - 用户ID
 * @returns {Promise<Object|null>} - 用户信息
 */
async function getUserById(userId) {
  return new Promise((resolve, reject) => {
    const sql = 'SELECT * FROM users WHERE id = ?';
    db.get(sql, [userId], (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

/**
 * 获取所有实验
 * @returns {Promise<Array<Object>>} - 实验列表
 */
async function getAllExperiments() {
  return new Promise((resolve, reject) => {
    const sql = 'SELECT * FROM experiments ORDER BY name';
    db.all(sql, [], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

module.exports = {
  login,
  batchImportUsers,
  changePassword,
  getAllUsers,
  getUserById,
  getAllExperiments
};