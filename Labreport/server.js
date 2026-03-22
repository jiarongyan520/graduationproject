const express = require('express');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./db/init');
const { processWordFile, generateGradedWord } = require('./utils/wordProcessor');
const { parseExcelFile } = require('./utils/excelProcessor');
const { gradeReport } = require('./utils/gradeService');
const { login, batchImportUsers, getAllUsers, getAllExperiments } = require('./utils/auth');

// 设置控制台输出为UTF-8
process.stdout.setEncoding('utf8');
process.stderr.setEncoding('utf8');

// 设置环境变量确保Node.js使用UTF-8编码
process.env.LANG = 'zh_CN.UTF-8';
process.env.LC_ALL = 'zh_CN.UTF-8';

// 重写console.log确保正确处理中文编码
const originalConsoleLog = console.log;
console.log = function(...args) {
  const processedArgs = args.map(arg => {
    if (typeof arg === 'string') {
      // 确保字符串正确编码
      try {
        return arg;
      } catch (e) {
        return arg;
      }
    }
    return arg;
  });
  originalConsoleLog.apply(console, processedArgs);
};

// 计算成绩分布
function calculateScoreDistribution(scores) {
  if (scores.length === 0) {
    return [];
  }
  
  const distribution = [
    { range: '90-100', count: 0, percentage: 0 },
    { range: '80-89', count: 0, percentage: 0 },
    { range: '70-79', count: 0, percentage: 0 },
    { range: '60-69', count: 0, percentage: 0 },
    { range: '0-59', count: 0, percentage: 0 }
  ];
  
  scores.forEach(score => {
    if (score >= 90) {
      distribution[0].count++;
    } else if (score >= 80) {
      distribution[1].count++;
    } else if (score >= 70) {
      distribution[2].count++;
    } else if (score >= 60) {
      distribution[3].count++;
    } else {
      distribution[4].count++;
    }
  });
  
  distribution.forEach(item => {
    item.percentage = (item.count / scores.length) * 100;
  });
  
  return distribution;
}

const app = express();
const port = 3000;

// 1. 确保所有响应使用UTF-8编码（前端解析中文的核心）- 放在所有中间件最前面
app.use((req, res, next) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // 添加Content-Security-Policy头，允许连接到本地主机和内联样式脚本
  res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' http://localhost:3000; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self';");
  next();
});

// 2. 确保请求体（POST/GET参数）编码强制为UTF-8
// 注意：不要使用req.setEncoding('utf8')，因为这会与body-parser冲突

// 3. 解析请求体，确保使用UTF-8编码
app.use(bodyParser.urlencoded({ 
  extended: true, 
  limit: '50mb',
  parameterLimit: 100000
}));
app.use(bodyParser.json({ 
  limit: '50mb',
  strict: true
}));

app.use(cookieParser());

// 4. 静态文件（CSS/JS/图片）响应编码指定
app.use(express.static('public', {
  setHeaders: (res, path) => {
    // 根据文件类型设置适当的Content-Type和charset
    if (path.endsWith('.html') || path.endsWith('.htm')) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
    } else if (path.endsWith('.css')) {
      res.setHeader('Content-Type', 'text/css; charset=utf-8');
    } else if (path.endsWith('.js')) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    } else if (path.endsWith('.json')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    // 图片文件不需要charset
  }
}));

app.use('/uploads', express.static('uploads', {
  setHeaders: (res, path) => {
    // 上传的文件主要是Word文档，不需要charset
  }
}));

// 5. 设置EJS模板引擎，确保模板渲染的编码处理
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// 重写EJS引擎，强制用utf8编码读取模板文件
const ejs = require('ejs');
app.engine('ejs', (filePath, options, callback) => {
  // 强制用utf8编码读取模板文件
  fs.readFile(filePath, 'utf8', (err, content) => {
    if (err) {
      return callback(err);
    }
    // 渲染模板
    const rendered = ejs.render(content, options);
    return callback(null, rendered);
  });
});

// 创建上传目录
if (!fs.existsSync('uploads')) {
  fs.mkdirSync('uploads');
}

// 配置文件上传 - 确保文件名和文件内容的编码处理
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    // 确保文件名使用UTF-8编码
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(originalName));
  }
});

const upload = multer({ 
  storage: storage,
  // 确保文件内容编码处理
  fileFilter: function (req, file, cb) {
    // 可以在这里添加文件类型验证
    cb(null, true);
  }
});
const uploadExcel = multer({ storage: storage });

// 首页
app.get('/', (req, res) => {
  res.render('login', { message: null });
});

app.get('/login', (req, res) => {
  res.render('login', { message: null });
});

app.post('/login', async (req, res) => {
  const { studentId, password } = req.body;
  try {
    const user = await login(studentId, password);
    if (user) {
      // 设置用户信息到cookie
      res.cookie('user', JSON.stringify(user), { maxAge: 24 * 60 * 60 * 1000 });
      if (user.role === 'admin') {
        res.redirect('/admin'); // 管理员跳转到控制台
      } else {
        res.redirect('/student'); // 学生跳转到个人页面
      }
    } else {
      // 登录失败
      res.render('login', {
        message: {
          type: 'alert-error',
          text: '用户名或密码错误'
        }
      });
    }
  } catch (error) {
    res.render('login', {
      message: {
        type: 'alert-error',
        text: `登录失败: ${error.message}`
      }
    });
  }
});

// 退出登录
app.get('/logout', (req, res) => {
  res.clearCookie('user');
  res.redirect('/login');
});

// 检查登录状态
function checkLogin(req, res, next) {
  // 安全检查req.cookies是否存在
  const userCookie = req.cookies && req.cookies.user;
  if (userCookie) {
    try {
      req.user = JSON.parse(userCookie);
      next();
    } catch (error) {
      res.clearCookie('user');
      res.redirect('/login');
    }
  } else {
    res.redirect('/login');
  }
}

// 学生页面
app.get('/student', checkLogin, async (req, res) => {
  try {
    const studentId = req.user.student_id;
    const sql = 'SELECT * FROM grades WHERE student_id = ? ORDER BY upload_time DESC';
    const grades = await new Promise((resolve, reject) => {
      db.all(sql, [studentId], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // 获取成绩统计数据
    const statsSql = 'SELECT AVG(score) as avg_score, COUNT(*) as total_reports, MAX(score) as highest_score, MIN(score) as lowest_score FROM grades WHERE student_id = ?';
    const stats = await new Promise((resolve, reject) => {
      db.get(statsSql, [studentId], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    // 获取所有成绩用于计算分布
    const gradesData = await new Promise((resolve, reject) => {
      const sql = 'SELECT score FROM grades WHERE student_id = ?';
      db.all(sql, [studentId], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // 计算成绩分布
    const scores = gradesData.map(row => row.score);
    const distribution = calculateScoreDistribution(scores);
    
    // 获取实验列表
    const experiments = await new Promise((resolve, reject) => {
      const sql = 'SELECT * FROM experiments ORDER BY name';
      db.all(sql, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // 获取按实验分组的统计数据
    const experimentStats = await new Promise((resolve, reject) => {
      const sql = 'SELECT experiment_batch, COUNT(*) as report_count, AVG(score) as avg_score, MAX(score) as highest_score FROM grades WHERE student_id = ? GROUP BY experiment_batch ORDER BY experiment_batch';
      db.all(sql, [studentId], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // 格式化统计数据
    const formattedStats = stats ? {
      totalReports: stats.total_reports || 0,
      averageScore: stats.avg_score || 0,
      highestScore: stats.highest_score || 0,
      lowestScore: stats.lowest_score || 0,
      distribution: distribution,
      experimentStats: experimentStats
    } : {
      totalReports: 0,
      averageScore: 0,
      highestScore: 0,
      lowestScore: 0,
      distribution: [],
      experimentStats: []
    };
    
    res.render('index', {
      message: null,
      grades: grades,
      stats: formattedStats,
      experiments: experiments
    });
  } catch (error) {
    res.render('index', {
      message: {
        type: 'alert-error',
        text: `获取成绩失败: ${error.message}`
      },
      grades: [],
      stats: null,
      experiments: []
    });
  }
});

// 上传报告
app.post('/upload', checkLogin, upload.single('reportFile'), async (req, res) => {
  try {
    const { studentId, experimentBatch } = req.body;
    const wordFile = req.file.path;
    
    // 1. 提取Word文档内容
    const reportContent = await processWordFile(wordFile);
    
    // 2. 获取实验信息和要求
    const experimentSql = 'SELECT description, requirements FROM experiments WHERE name = ?';
    const experiment = await new Promise((resolve, reject) => {
      db.get(experimentSql, [experimentBatch], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    const experimentDescription = experiment ? experiment.description : '';
    const experimentRequirements = experiment ? experiment.requirements : '';
    
    // 3. 批改报告
    const gradingResult = await gradeReport(reportContent, experimentBatch, experimentRequirements, experimentDescription);
    
    // 4. 生成批改后的Word文件
    const gradedFileName = `graded-${Date.now()}-${req.file.originalname}`;
    const gradedFile = path.join('uploads', gradedFileName);
    await generateGradedWord(wordFile, gradedFile, gradingResult);
    
    // 5. 获取学生信息
    const userSql = 'SELECT student_name FROM users WHERE student_id = ?';
    const user = await new Promise((resolve, reject) => {
      db.get(userSql, [studentId], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    const studentName = user ? user.student_name : '';
    
    // 6. 获取实验列表
    const experiments = await new Promise((resolve, reject) => {
      const sql = 'SELECT * FROM experiments ORDER BY name';
      db.all(sql, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // 7. 保存批改结果到数据库
    const sql = `
      INSERT INTO grades (student_id, student_name, experiment_batch, original_file, graded_file, score, comment)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    await new Promise((resolve, reject) => {
      db.run(sql, [studentId, studentName, experimentBatch, req.file.filename, gradedFileName, gradingResult.score, gradingResult.comment], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    // 8. 显示成功提示
    res.render('index', {
      message: {
        type: 'alert-success',
        text: `报告批改成功，得分：${gradingResult.score}分`
      },
      grades: [],
      stats: null,
      experiments: experiments
    });
    
  } catch (error) {
    console.error('批改报告失败:', error);
    
    // 获取实验列表
    const experiments = await new Promise((resolve, reject) => {
      const sql = 'SELECT * FROM experiments ORDER BY name';
      db.all(sql, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    res.render('index', {
      message: {
        type: 'alert-error',
        text: `批改失败: ${error.message}`
      },
      grades: [],
      stats: null,
      experiments: experiments
    });
  }
});

// 查询成绩
app.get('/query', checkLogin, async (req, res) => {
  try {
    const studentId = req.query.studentId || req.user.student_id;
    const sql = 'SELECT * FROM grades WHERE student_id = ? ORDER BY upload_time DESC';
    const grades = await new Promise((resolve, reject) => {
      db.all(sql, [studentId], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // 获取实验列表
    const experiments = await new Promise((resolve, reject) => {
      const sql = 'SELECT * FROM experiments ORDER BY name';
      db.all(sql, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    res.render('index', {
      message: null,
      grades: grades,
      stats: null,
      experiments: experiments
    });
  } catch (error) {
    // 获取实验列表
    const experiments = await new Promise((resolve, reject) => {
      const sql = 'SELECT * FROM experiments ORDER BY name';
      db.all(sql, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    res.render('index', {
      message: {
        type: 'alert-error',
        text: `查询失败: ${error.message}`
      },
      grades: [],
      stats: null,
      experiments: experiments
    });
  }
});

// 管理员页面
app.get('/admin', async (req, res) => {
  try {
    const users = await getAllUsers();
    const experiments = await getAllExperiments();
    res.render('admin', {
      message: null,
      users: users,
      experiments: experiments
    });
  } catch (error) {
    res.render('admin', {
      message: {
        type: 'alert-error',
        text: `获取数据失败: ${error.message}`
      },
      users: [],
      experiments: []
    });
  }
});

// 批量导入用户 - 处理Excel文件
app.post('/admin/import', checkLogin, uploadExcel.single('excelFile'), async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.redirect('/');
    return;
  }
  
  // 检查文件是否存在
  if (!req.file) {
    const allUsers = await getAllUsers();
    const experiments = await getAllExperiments();
    res.render('admin', {
      message: {
        type: 'alert-error',
        text: '请选择要上传的Excel文件'
      },
      users: allUsers,
      experiments: experiments
    });
    return;
  }
  
  try {
    console.log('开始批量导入，文件路径:', req.file.path);
    const excelFile = req.file.path;
    const users = await parseExcelFile(excelFile);
    console.log('解析Excel成功，用户数量:', users.length);
    const count = await batchImportUsers(users);
    console.log('批量导入成功，导入数量:', count);
    
    const allUsers = await getAllUsers();
    const experiments = await getAllExperiments();
    res.render('admin', {
      message: {
        type: 'alert-success',
        text: `批量导入成功，共导入 ${count} 个用户`
      },
      users: allUsers,
      experiments: experiments
    });
  } catch (error) {
    console.error('批量导入失败:', error);
    const allUsers = await getAllUsers();
    const experiments = await getAllExperiments();
    res.render('admin', {
      message: {
        type: 'alert-error',
        text: `导入失败: ${error.message}`
      },
      users: allUsers,
      experiments: experiments
    });
  }
});

// 添加实验 - 处理添加实验请求
app.post('/admin/experiments/add', checkLogin, async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.redirect('/');
    return;
  }
  
  try {
    const { name, description, requirements } = req.body;
    const sql = 'INSERT INTO experiments (name, description, requirements) VALUES (?, ?, ?)';
    await new Promise((resolve, reject) => {
      db.run(sql, [name, description, requirements], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    const users = await getAllUsers();
    const experiments = await getAllExperiments();
    res.render('admin', {
      message: {
        type: 'alert-success',
        text: '实验添加成功'
      },
      users: users,
      experiments: experiments
    });
  } catch (error) {
    const users = await getAllUsers();
    const experiments = await getAllExperiments();
    res.render('admin', {
      message: {
        type: 'alert-error',
        text: `实验添加失败: ${error.message}`
      },
      users: users,
      experiments: experiments
    });
  }
});

// 更新实验 - 处理更新实验请求
app.post('/admin/experiments/update/:id', checkLogin, async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.redirect('/');
    return;
  }
  
  try {
    const { id } = req.params;
    const { name, description, requirements } = req.body;
    
    console.log('编辑实验，ID:', id);
    console.log('表单数据:', { name, description, requirements });
    
    // 检查必填字段
    if (!name || !description || !requirements) {
      console.log('必填字段缺失');
      res.json({
        success: false,
        message: '请填写所有必填字段'
      });
      return;
    }
    
    const sql = 'UPDATE experiments SET name = ?, description = ?, requirements = ? WHERE id = ?';
    await new Promise((resolve, reject) => {
      db.run(sql, [name, description, requirements, id], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    console.log('实验更新成功');
    res.json({
      success: true,
      message: '实验编辑成功'
    });
  } catch (error) {
    console.error('编辑实验出错:', error);
    res.json({
      success: false,
      message: error.message
    });
  }
});

// 删除实验 - 处理删除实验请求
app.post('/admin/experiments/delete/:id', checkLogin, async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    console.log('删除实验失败：权限不足');
    res.redirect('/');
    return;
  }
  
  try {
    const { id } = req.params;
    console.log('正在删除实验，ID:', id);
    
    // 先检查实验是否存在
    const checkSql = 'SELECT * FROM experiments WHERE id = ?';
    const experiment = await new Promise((resolve, reject) => {
      db.get(checkSql, [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    if (!experiment) {
      console.log('删除实验失败：实验不存在，ID:', id);
      res.json({
        success: false,
        message: '实验不存在'
      });
      return;
    }
    
    const sql = 'DELETE FROM experiments WHERE id = ?';
    await new Promise((resolve, reject) => {
      db.run(sql, [id], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    console.log('实验删除成功，ID:', id);
    res.json({
      success: true,
      message: '实验删除成功'
    });
  } catch (error) {
    console.error('删除实验出错:', error);
    res.json({
      success: false,
      message: error.message
    });
  }
});

// 搜索实验
app.get('/admin/experiments/search', checkLogin, (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.redirect('/');
    return;
  }
  
  const keyword = req.query.keyword || '';
  console.log('搜索关键词:', keyword);
  
  try {
    const sql = 'SELECT * FROM experiments WHERE name LIKE ? OR description LIKE ?';
    const searchTerm = `%${keyword}%`;
    console.log('SQL查询:', sql, [searchTerm, searchTerm]);
    
    db.all(sql, [searchTerm, searchTerm], (err, experiments) => {
      if (err) {
        console.error('搜索实验出错:', err);
        res.json({ success: false, error: err.message });
      } else {
        console.log('搜索结果:', experiments);
        res.json({ success: true, experiments: experiments });
      }
    });
  } catch (error) {
    console.error('搜索实验失败:', error);
    res.json({ success: false, error: error.message });
  }
});

// 获取实验详情 - 用于编辑实验
app.get('/admin/experiments/:id', checkLogin, (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.redirect('/');
    return;
  }
  
  const { id } = req.params;
  const sql = 'SELECT * FROM experiments WHERE id = ?';
  
  db.get(sql, [id], (err, experiment) => {
    if (err) {
      res.json({ success: false, error: err.message });
    } else {
      res.json({ success: true, experiment: experiment });
    }
  });
});

// 批量批改报告
app.post('/admin/batch-grade', checkLogin, async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.status(403).json({ success: false, message: '权限不足' });
    return;
  }
  
  try {
    // 获取所有未批改的报告
    const sql = 'SELECT * FROM grades WHERE score IS NULL OR score = 0';
    const reports = await new Promise((resolve, reject) => {
      db.all(sql, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    if (reports.length === 0) {
      res.json({ success: true, message: '没有需要批改的报告' });
      return;
    }
    
    // 批量批改报告
    for (const report of reports) {
      // 获取实验信息和要求
      const experimentSql = 'SELECT description, requirements FROM experiments WHERE name = ?';
      const experiment = await new Promise((resolve, reject) => {
        db.get(experimentSql, [report.experiment_batch], (err, row) => {
          if (err) reject(err);
          else resolve(row);
        });
      });
      
      const experimentDescription = experiment ? experiment.description : '';
      const experimentRequirements = experiment ? experiment.requirements : '';
      
      // 读取Word文档内容
      const originalFile = path.join('uploads', report.original_file);
      const reportContent = await processWordFile(originalFile);
      
      // 调用DeepSeek API进行批改
      const gradingResult = await gradeReport(reportContent, report.experiment_batch, experimentRequirements, experimentDescription);
      
      // 生成批改后的Word文件
      const gradedFileName = `graded-${Date.now()}-${report.id}.docx`;
      const gradedFile = path.join('uploads', gradedFileName);
      await generateGradedWord(originalFile, gradedFile, gradingResult);
      
      // 更新数据库
      const updateSql = `
        UPDATE grades 
        SET graded_file = ?, score = ?, comment = ? 
        WHERE id = ?
      `;
      await new Promise((resolve, reject) => {
        db.run(updateSql, [gradedFileName, gradingResult.score, gradingResult.comment, report.id], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
    
    res.json({ success: true, message: `批量批改完成，共批改 ${reports.length} 份报告` });
  } catch (error) {
    console.error('批量批改失败:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 批量批改报告 - 支持文件夹选择
app.post('/admin/batch-grade-local', checkLogin, upload.array('reportFiles'), async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.status(403).json({ success: false, message: '权限不足' });
    return;
  }
  
  try {
    const files = req.files;
    const experimentName = req.body.experimentName;
    
    if (!files || files.length === 0) {
      res.status(400).json({ success: false, message: '请选择要批改的文件' });
      return;
    }
    
    if (!experimentName) {
      res.status(400).json({ success: false, message: '请选择实验' });
      return;
    }
    
    // 获取实验信息和要求
    const experimentSql = 'SELECT description, requirements FROM experiments WHERE name = ?';
    const experiment = await new Promise((resolve, reject) => {
      db.get(experimentSql, [experimentName], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    const experimentDescription = experiment ? experiment.description : '';
    const experimentRequirements = experiment ? experiment.requirements : '';
    
    // 引入jszip库
    const JSZip = require('jszip');
    const zip = new JSZip();
    
    let successCount = 0;
    let savedToDbCount = 0;
    
    // 处理每个文件
    for (const file of files) {
      try {
        // 从文件名中提取学号和姓名
        // 文件名格式：学号_姓名_实验名称.docx 或 学号_姓名.docx
        const fileName = path.basename(file.originalname, path.extname(file.originalname));
        const fileNameParts = fileName.split('_');
        
        let studentId = '';
        let studentName = '';
        
        // 解析文件名获取学号和姓名
        if (fileNameParts.length >= 2) {
          studentId = fileNameParts[0];
          studentName = fileNameParts[1];
        } else {
          console.warn(`文件名格式不正确，无法提取学号和姓名: ${file.originalname}`);
          // 跳过处理该文件
          fs.unlinkSync(file.path);
          continue;
        }
        
        // 读取Word文档内容
        const reportContent = await processWordFile(file.path);
        
        // 调用DeepSeek API进行批改
        const gradingResult = await gradeReport(reportContent, experimentName, experimentRequirements, experimentDescription);
        
        // 生成批改后的Word文件
        const gradedFileName = `graded-${Date.now()}-${path.basename(file.originalname)}`;
        const gradedFile = path.join('uploads', gradedFileName);
        await generateGradedWord(file.path, gradedFile, gradingResult);
        
        // 添加到ZIP
        if (fs.existsSync(gradedFile)) {
          const fileContent = fs.readFileSync(gradedFile);
          // 生成ZIP中的文件名
          const zipFileName = `${studentId}_${studentName}_${gradingResult.score}分.docx`;
          // 添加文件到ZIP，确保二进制模式
          zip.file(zipFileName, fileContent, { binary: true });
          successCount++;
          
          // 保存到数据库
          try {
            const insertSql = `
              INSERT INTO grades (student_id, student_name, experiment_batch, original_file, graded_file, score, comment)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `;
            await new Promise((resolve, reject) => {
              db.run(insertSql, [
                studentId,
                studentName,
                experimentName,
                file.filename,
                gradedFileName,
                gradingResult.score,
                gradingResult.comment
              ], (err) => {
                if (err) reject(err);
                else resolve();
              });
            });
            savedToDbCount++;
            console.log(`成功保存到数据库: ${studentId} - ${studentName} - ${gradingResult.score}分`);
          } catch (dbError) {
            console.error(`保存到数据库失败: ${studentId} - ${studentName}`, dbError);
          }
        }
        
        // 删除临时文件
        fs.unlinkSync(file.path);
        // 注意：这里保留gradedFile文件，以便后续下载
        
      } catch (error) {
        console.error(`批改文件 ${file.originalname} 失败:`, error);
        // 清理临时文件
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
        continue;
      }
    }
    
    if (successCount === 0) {
      res.status(500).json({ success: false, message: '批量批改失败，没有成功批改的文件' });
      return;
    }
    
    // 生成ZIP文件
    const zipContent = await zip.generateAsync({ type: 'nodebuffer' });
    
    // 保存ZIP文件到上传目录
    const zipFileName = `graded_reports_${Date.now()}.zip`;
    const zipFilePath = path.join('uploads', zipFileName);
    fs.writeFileSync(zipFilePath, zipContent);
    
    // 生成下载链接
    const downloadUrl = `/download/${zipFileName}`;
    
    res.json({ 
      success: true, 
      message: `批量批改完成，成功批改 ${successCount} 份报告，失败 ${files.length - successCount} 份，保存到数据库 ${savedToDbCount} 份`,
      downloadUrl: downloadUrl
    });
    
  } catch (error) {
    console.error('批量批改失败:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 批量批改报告 - 支持文件夹选择
app.post('/api/batch-grade', checkLogin, upload.array('reports'), async (req, res) => {
  if (req.user.role !== 'admin') {
    res.status(403).json({ success: false, message: '权限不足' });
    return;
  }
  
  try {
    const files = req.files;
    const experimentName = req.body.experimentName;
    
    if (!files || files.length === 0) {
      res.status(400).json({ success: false, message: '请选择要批改的文件' });
      return;
    }
    
    if (!experimentName) {
      res.status(400).json({ success: false, message: '请选择实验' });
      return;
    }
    
    const experimentSql = 'SELECT description, requirements FROM experiments WHERE name = ?';
    const experiment = await new Promise((resolve, reject) => {
      db.get(experimentSql, [experimentName], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
    
    const experimentDescription = experiment ? experiment.description : '';
    const experimentRequirements = experiment ? experiment.requirements : '';
    
    const JSZip = require('jszip');
    const zip = new JSZip();
    
    let successCount = 0;
    let savedToDbCount = 0;
    const results = [];
    
    for (const file of files) {
      try {
        const fileName = path.basename(file.originalname, path.extname(file.originalname));
        const fileNameParts = fileName.split('_');
        
        let studentId = '';
        let studentName = '';
        
        if (fileNameParts.length >= 2) {
          studentId = fileNameParts[0];
          studentName = fileNameParts[1];
        } else {
          console.warn(`文件名格式不正确，无法提取学号和姓名: ${file.originalname}`);
          fs.unlinkSync(file.path);
          continue;
        }
        
        const reportContent = await processWordFile(file.path);
        const gradingResult = await gradeReport(reportContent, experimentName, experimentRequirements, experimentDescription);
        
        const gradedFileName = `graded-${Date.now()}-${path.basename(file.originalname)}`;
        const gradedFile = path.join('uploads', gradedFileName);
        await generateGradedWord(file.path, gradedFile, gradingResult);
        
        if (fs.existsSync(gradedFile)) {
          const fileContent = fs.readFileSync(gradedFile);
          const zipFileName = `${studentId}_${studentName}_${gradingResult.score}分.docx`;
          zip.file(zipFileName, fileContent, { binary: true });
          
          const userSql = 'SELECT student_name FROM users WHERE student_id = ?';
          const user = await new Promise((resolve, reject) => {
            db.get(userSql, [studentId], (err, row) => {
              if (err) reject(err);
              else resolve(row);
            });
          });
          
          const dbStudentName = user ? user.student_name : studentName;
          
          const insertSql = `
            INSERT INTO grades (student_id, student_name, experiment_batch, original_file, graded_file, score, comment)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `;
          await new Promise((resolve, reject) => {
            db.run(insertSql, [studentId, dbStudentName, experimentName, file.filename, gradedFileName, gradingResult.score, gradingResult.comment], (err) => {
              if (err) reject(err);
              else resolve();
            });
          });
          
          savedToDbCount++;
          successCount++;
          
          results.push({
            studentId,
            studentName: dbStudentName,
            score: gradingResult.score,
            comment: gradingResult.comment.substring(0, 50) + '...'
          });
        }
        
        fs.unlinkSync(file.path);
        
      } catch (error) {
        console.error(`批改文件 ${file.originalname} 失败:`, error.message);
      }
    }
    
    const zipFileName = `batch-graded-${Date.now()}.zip`;
    const zipPath = path.join('uploads', zipFileName);
    const zipContent = await zip.generateAsync({ type: 'nodebuffer' });
    fs.writeFileSync(zipPath, zipContent);
    
    res.json({
      success: true,
      message: `批量批改完成，成功批改 ${successCount} 份报告，保存到数据库 ${savedToDbCount} 份`,
      reports: results,
      zipFile: zipFileName
    });
    
  } catch (error) {
    console.error('批量批改失败:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 批量导出批改结果 - 生成ZIP文件
app.get('/admin/batch-export', checkLogin, async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: '权限不足' });
    return;
  }
  
  try {
    // 获取所有报告
    const sql = 'SELECT * FROM grades';
    const reports = await new Promise((resolve, reject) => {
      db.all(sql, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    if (reports.length === 0) {
      res.status(404).json({ error: '没有找到批改报告' });
      return;
    }
    
    // 引入jszip库
    const JSZip = require('jszip');
    const zip = new JSZip();
    
    // 收集所有批改后的Word文件并添加到ZIP
    for (const report of reports) {
      const sourceFile = path.join(__dirname, 'uploads', report.graded_file);
      
      if (fs.existsSync(sourceFile)) {
        // 读取文件内容
        const fileContent = fs.readFileSync(sourceFile);
        // 添加到ZIP
        zip.file(`${report.student_id}_${report.experiment_batch}_${report.score}分.docx`, fileContent);
      }
    }
    
    // 生成ZIP文件
    const zipContent = await zip.generateAsync({ type: 'nodebuffer' });
    
    // 设置响应头，确保文件正确下载
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename=graded_reports_${Date.now()}.zip`);
    res.setHeader('Content-Length', zipContent.length);
    
    // 发送ZIP文件
    res.send(zipContent);
  } catch (error) {
    console.error('批量导出失败:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取所有批改报告 - 用于管理员查看
app.get('/admin/reports', checkLogin, async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: '权限不足' });
    return;
  }
  
  try {
    // 获取所有批改报告
    const sql = 'SELECT * FROM grades ORDER BY upload_time DESC';
    const reports = await new Promise((resolve, reject) => {
      db.all(sql, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    // 格式化报告数据
    const formattedReports = reports.map(report => ({
      id: report.id,
      student_id: report.student_id,
      student_name: report.student_name,
      experiment_batch: report.experiment_batch,
      score: report.score || 0,
      upload_time: report.upload_time
    }));
    
    res.json(formattedReports);
  } catch (error) {
    console.error('获取批改报告失败:', error);
    res.status(500).json({ error: error.message });
  }
});

// 导出成绩统计
app.post('/admin/export-stats', checkLogin, async (req, res) => {
  // 权限检查
  if (req.user.role !== 'admin') {
    res.redirect('/');
    return;
  }
  
  try {
    const { format, experimentName } = req.body;
    
    console.log('导出统计 - 实验名称:', experimentName);
    console.log('导出统计 - 导出格式:', format);
    
    // 构建查询SQL语句
    let sql = 'SELECT * FROM grades';
    const params = [];
    
    if (experimentName) {
      sql += ' WHERE experiment_batch = ?';
      params.push(experimentName);
    }
    
    sql += ' ORDER BY student_id, experiment_batch';
    
    console.log('导出统计 - SQL查询:', sql);
    console.log('导出统计 - 查询参数:', params);
    
    const grades = await new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
    
    console.log('导出统计 - 成绩记录数:', grades.length);
    
    if (grades.length === 0) {
        const users = await getAllUsers();
        const experiments = await getAllExperiments();
        res.render('admin', {
          message: {
            type: 'alert-error',
            text: experimentName ? `该实验批次没有成绩数据` : '没有成绩数据'
          },
          users: users,
          experiments: experiments
        });
        return;
      }
    
    // 提取所有实验批次
    const uniqueExperiments = [...new Set(grades.map(grade => grade.experiment_batch))].sort();
    
    // 按学生整理成绩数据
    const studentGrades = {};
    grades.forEach(grade => {
      const key = `${grade.student_id}_${grade.student_name}`;
      if (!studentGrades[key]) {
        studentGrades[key] = {
          student_id: grade.student_id,
          student_name: grade.student_name
        };
      }
      studentGrades[key][grade.experiment_batch] = grade.score;
    });
    
    // 格式化数据为数组
    const formattedData = Object.values(studentGrades);
    
    // 生成并导出文件
    if (format === 'xlsx') {
      const XLSX = require('xlsx');
      
      // 准备Excel数据
      const excelData = formattedData.map(student => {
        const row = {
          'Student ID': student.student_id,
          'Student Name': student.student_name
        };
        // 添加每个实验的成绩
        uniqueExperiments.forEach(experiment => {
          row[experiment] = student[experiment] || '';
        });
        return row;
      });
      
      // 生成Excel工作簿
      const worksheet = XLSX.utils.json_to_sheet(excelData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Grades');
      
      // 生成Excel文件
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' });
      
      // 设置响应头，确保文件正确下载
      const encodedFilename = encodeURIComponent('grades_' + Date.now() + '.xlsx');
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${encodedFilename}"; filename*=UTF-8''${encodedFilename}`);
      res.setHeader('Content-Length', excelBuffer.length);
      
      // 发送Excel文件
      res.send(excelBuffer);
    } else {
      // 生成CSV文件
      // 生成表头
      const header = ['Student ID', 'Student Name', ...uniqueExperiments].join(',');
      
      // 生成数据行
      const csvRows = formattedData.map(student => {
        const row = [student.student_id, student.student_name];
        uniqueExperiments.forEach(experiment => {
          row.push(student[experiment] || '');
        });
        return row.join(',');
      });
      
      // 组合CSV内容
      const csvContent = [header, ...csvRows].join('\n');
      
      // 设置响应头，确保文件正确下载
      const encodedFilename = encodeURIComponent('grades_' + Date.now() + '.csv');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${encodedFilename}"; filename*=UTF-8''${encodedFilename}`);
      
      // 发送CSV文件
      res.send(csvContent);
    }
  } catch (error) {
    console.error('导出统计失败:', error);
    const users = await getAllUsers();
    const experiments = await getAllExperiments();
    res.render('admin', {
      message: {
        type: 'alert-error',
        text: `导出失败: ${error.message}`
      },
      users: users,
      experiments: experiments
    });
  }
});

// 下载文件
app.get('/download/:filename', checkLogin, (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(__dirname, 'uploads', filename);
  
  if (fs.existsSync(filePath)) {
    // 确保文件名正确编码
    const encodedFilename = encodeURIComponent(filename);
    res.setHeader('Content-Disposition', `attachment; filename="${encodedFilename}"; filename*=UTF-8''${encodedFilename}`);
    res.sendFile(filePath);
  } else {
    res.status(404).send('文件不存在');
  }
});

// 检查API状态
app.get('/api/check-api-status', (req, res) => {
  try {
    const config = require('./config');
    const apiKey = config.deepseek.apiKey;
    
    if (!apiKey) {
      return res.json({
        valid: false,
        message: 'API密钥未配置，请在config.js中设置apiKey'
      });
    }
    
    if (apiKey === 'your-deepseek-api-key') {
      return res.json({
        valid: false,
        message: 'API密钥为示例值，请替换为真实的DeepSeek API密钥'
      });
    }
    
    if (!apiKey.startsWith('sk-')) {
      return res.json({
        valid: false,
        message: 'API密钥格式不正确，应以"sk-"开头'
      });
    }
    
    if (apiKey.length < 20) {
      return res.json({
        valid: false,
        message: 'API密钥长度不足，可能无效'
      });
    }
    
    res.json({
      valid: true,
      message: 'API配置正常'
    });
  } catch (error) {
    res.json({
      valid: false,
      message: '检查API状态时出错: ' + error.message
    });
  }
});

// 启动服务器
app.listen(port, () => {
  console.log(`服务器运行在 http://localhost:${port}`);
});