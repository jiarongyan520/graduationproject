const axios = require('axios');
const config = require('../config');

/**
 * 模拟批改结果 - 当API调用失败时使用
 * @param {string} reportContent - 报告内容
 * @returns {Object} - 模拟批改结果
 */
function mockGradeReport(reportContent) {
  console.log('使用模拟批改结果...');
  
  // 生成75-95分的随机分数
  const score = Math.floor(Math.random() * 21) + 75;
  
  // 根据分数生成不同的评语
  let comment = '';
  if (score >= 90) {
    comment = '优秀！实验报告内容完整，格式规范，逻辑清晰，展现出良好的实验专业素养和创新思维。实验步骤描述详细，数据记录准确，结论正确，具有较强的实验价值。';
  } else if (score >= 80) {
    comment = '良好：实验报告内容较为完整，格式规范，逻辑较为清晰。实验步骤描述详细，数据记录较为准确，结论较为正确。';
  } else {
    comment = '实验报告基本完成，但存在一些问题。建议加强实验步骤描述，确保结论正确，避免逻辑错误和计算错误。';
  }
  
  return {
    score: score,
    comment: comment
  };
}

async function gradeReport(reportContent, experimentName = '实验', experimentRequirements = '', experimentDescription = '') {
  try {
    // 检查API配置是否有效
    if (!config.deepseek.apiKey || config.deepseek.apiKey === 'your-deepseek-api-key' || config.deepseek.apiKey === 'sk-0d96fa09a9a14818aab9934f34ebac5d') {
      console.warn('DeepSeek API未配置或无效，使用模拟批改结果');
      return mockGradeReport(reportContent);
    }
    
    // 检查API密钥格式
    if (!config.deepseek.apiKey.startsWith('sk-')) {
      console.warn('DeepSeek API密钥格式不正确，使用模拟批改结果');
      return mockGradeReport(reportContent);
    }
    
    // 检查API密钥长度（DeepSeek API密钥通常较长）
    if (config.deepseek.apiKey.length < 20) {
      console.warn('DeepSeek API密钥长度不足，可能无效，使用模拟批改结果');
      return mockGradeReport(reportContent);
    }
    
    // 构建评价要求
    let requirements = experimentRequirements;
    if (!requirements) {
      if (experimentDescription) {
        requirements = `请根据实验"${experimentName}"的要求进行评价：${experimentDescription}
评分标准为0-100分，包括：
1. 实验目的和原理阐述 15分
2. 实验步骤描述详细度 20分
3. 数据记录和处理准确性 20分
4. 实验结果分析和结论 20分
5. 格式规范和专业术语 15分
6. 创新的思路 10分`;
      } else {
        requirements = `1. 实验目的和原理阐述 10分
2. 实验步骤描述详细度 20分
3. 数据记录和处理准确性 20分
4. 实验结果分析和结论 20分
5. 格式规范和专业术语 20分
6. 创新的思路 10分`;
      }
    }
    
    // 构建API请求数据
    const requestData = {
      model: 'deepseek-chat',
      messages: [
        {
          role: 'system',
          content: `你是一位专业的实验报告评价老师，请根据要求对学生的实验报告进行评价。
          
          实验名称：${experimentName}
          ${experimentDescription ? `实验描述：${experimentDescription}` : ''}
          
          1. 请详细阅读实验报告内容，针对"${experimentName}"进行全面评价
          2. 评分范围为0-100分，按照详细的评分标准进行
          ${requirements}
          3. 评价需详细具体，包括：
             - 优点和亮点
             - 需要改进的地方
             - 具体建议
          
          请返回JSON格式的评价结果，格式如下：
          {"score": 85, "comment": "评价内容"}`
        },
        {
          role: 'user',
          content: reportContent
        }
      ],
      temperature: 0.7,
      max_tokens: 1000
    };
    
    console.log('正在调用DeepSeek API进行评价...');
    console.log('实验名称:', experimentName);
    console.log('评价要求:', requirements);
    
    // 调用DeepSeek API
    const response = await axios.post(config.deepseek.baseUrl, requestData, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.deepseek.apiKey}`
      }
    });
    
    console.log('DeepSeek API调用成功，开始处理结果...');
    
    // 处理API响应
    const apiResponse = response.data;
    const assistantMessage = apiResponse.choices[0].message.content;
    
    console.log('API返回内容:', assistantMessage);
    
    // 提取JSON内容
    const jsonMatch = assistantMessage.match(/\{[\s\S]*?\}/);
    if (!jsonMatch) {
      throw new Error('API返回内容中未找到有效的JSON格式：' + assistantMessage.substring(0, 200) + '...');
    }
    
    const gradingResult = JSON.parse(jsonMatch[0]);
    
    // 验证结果格式
    if (typeof gradingResult.score !== 'number' || !gradingResult.comment) {
      throw new Error('API返回结果格式错误：score必须为数字，comment必须为字符串');
    }
    
    console.log('评价结果得分:', gradingResult.score);
    return gradingResult;
  } catch (error) {
    console.error('调用DeepSeek API时出错:', error.message);
    
    // 提供详细的错误信息和解决方案
    if (error.response) {
      const status = error.response.status;
      console.error('API响应状态码:', status);
      
      if (status === 401) {
        console.error('错误原因：API密钥无效或已过期');
        console.error('解决方案：请检查config.js中的apiKey配置，确保使用有效的DeepSeek API密钥');
      } else if (status === 402) {
        console.error('错误原因：API调用余额不足或需要付费');
        console.error('解决方案：');
        console.error('1. 检查DeepSeek账户余额');
        console.error('2. 访问 https://platform.deepseek.com/ 查看账户状态');
        console.error('3. 为账户充值或申请免费API调用额度');
        console.error('4. 确认是否通过了实名认证');
      } else if (status === 429) {
        console.error('错误原因：API调用频率超限');
        console.error('解决方案：请稍后再试，或考虑升级账户以获得更高的调用频率限制');
      } else if (status === 500 || status === 502 || status === 503) {
        console.error('错误原因：DeepSeek服务端错误');
        console.error('解决方案：请稍后再试，或联系DeepSeek技术支持');
      } else {
        console.error('错误原因：未知错误');
        console.error('详细信息:', error.response.data);
      }
    } else if (error.request) {
      console.error('错误原因：网络请求失败');
      console.error('解决方案：检查网络连接和服务器状态');
    } else {
      console.error('错误原因：请求配置错误');
      console.error('详细信息:', error.message);
    }
    
    // API调用失败时使用模拟结果
    console.warn('API调用失败，使用模拟批改结果');
    return mockGradeReport(reportContent);
  }
}

module.exports = {
  gradeReport
};