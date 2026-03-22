// 系统配置文件
module.exports = {
  deepseek: {
    apiKey: 'sk-eace11349f16486abab1e462f5181a04', // 已替换为实际的DeepSeek API密钥
    baseUrl: 'https://api.deepseek.com/v1/chat/completions'
  },
  server: {
    port: 3000
  },
  upload: {
    maxSize: 50 * 1024 * 1024, // 50MB
    allowedTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
  },
  experiments: {
    // 实验管理配置
    defaultExperiment: '实验一',
    // 初始实验列表
    list: [
      {
        name: '实验一',
        description: '血液实验',
        requirements: '1. 实验目的明确\n2. 实验原理详细\n3. 实验步骤详细\n4. 数据记录完整\n5. 分析讨论深入\n6. 结论正确'
      },
      {
        name: '实验二',
        description: '进阶实验',
        requirements: '1. 实验设计合理\n2. 数据处理正确\n3. 结果分析深入\n4. 结论具有创新性'
      }
    ]
  }
};