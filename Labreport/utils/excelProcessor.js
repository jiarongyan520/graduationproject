const xlsx = require('xlsx');
const fs = require('fs');

/**
 * 解析Excel文件，提取用户数据
 * @param {string} filePath - Excel文件路径
 * @returns {Promise<Array<Object>>} - 用户数据数组
 */
async function parseExcelFile(filePath) {
  return new Promise((resolve, reject) => {
    try {
      // 读取Excel文件
      const workbook = xlsx.readFile(filePath);
      
      // 获取第一个工作表
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      // 将工作表转换为JSON数据
      const jsonData = xlsx.utils.sheet_to_json(worksheet);
      
      // 处理数据，提取学号、姓名、密码
      const users = jsonData.map(row => {
        // 支持不同的列名格式
        const studentId = row['学号'] || row['student_id'] || row['id'];
        const studentName = row['姓名'] || row['student_name'] || row['name'];
        const password = row['默认密码'] || row['password'] || row['pwd'] || '123456';
        
        return {
          student_id: studentId,
          student_name: studentName,
          password: password
        };
      }).filter(user => user.student_id && user.student_name); // 过滤掉无效数据
      
      // 删除临时文件
      fs.unlinkSync(filePath);
      
      resolve(users);
    } catch (error) {
      console.error('解析Excel文件失败:', error);
      reject(new Error('解析Excel文件失败，请检查文件格式'));
    }
  });
}

module.exports = {
  parseExcelFile
};