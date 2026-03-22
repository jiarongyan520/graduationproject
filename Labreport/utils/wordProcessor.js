const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle, ShadingType } = require('docx');
const fs = require('fs');
const mammoth = require('mammoth');

/**
 * 提取Word文档的纯文本内容
 * @param {string} filePath - Word文件路径
 * @returns {Promise<string>} - 返回提取的文本内容
 */
async function processWordFile(filePath) {
  try {
    const result = await mammoth.extractRawText({
      path: filePath
    });
    return result.value;
  } catch (error) {
    console.error('处理Word文件时出错:', error);
    throw new Error('处理Word文件时出错，请检查文件格式是否正确');
  }
}

/**
 * 生成批改后的Word文档
 * @param {string} originalFilePath - 原始Word文件路径
 * @param {string} outputFilePath - 输出文件路径
 * @param {Object} gradingResult - 批改结果，包含score和comment
 * @returns {Promise<void>}
 */
async function generateGradedWord(originalFilePath, outputFilePath, gradingResult) {
  try {
    // 读取原始 Word 文件并提取纯文本内容
    const originalTextContent = await processWordFile(originalFilePath);
    // 此处原内容为空，仅包含无效字符，已清除
    // 确保评语是字符串且不为空
    const comment = typeof gradingResult.comment === 'string' ? gradingResult.comment : '暂无评语';
    
    const doc = new Document({
      styles: {
        default: {
          run: {
            font: 'SimSun',
          },
        },
      },
      sections: [
        {
          properties: {},
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: '实验报告批改结果',

                  bold: true,
                  size: 48
                })
              ],
              heading: HeadingLevel.HEADING_1,
              alignment: AlignmentType.CENTER,
              border: {
                top: {
                  style: BorderStyle.SINGLE,
                  size: 24,
                  color: 'FF0000'
                },
                bottom: {
                  style: BorderStyle.SINGLE,
                  size: 24,
                  color: 'FF0000'
                }
              },
              shading: {
                type: ShadingType.SOLID,
                color: 'FFE4E4'
              }
            }),
            
            new Paragraph({
              children: [
                new TextRun({
                  text: '成绩：',
                  bold: true,
                  size: 32
                }),
                new TextRun({
                  text: `${gradingResult.score}分`,
                  bold: true,
                  size: 40,
                  color: 'FF0000'
                })
              ],
              alignment: AlignmentType.CENTER,
              spacing: {
                after: 200
              }
            }),
            
            new Paragraph({
              children: [
                new TextRun({
                  text: '评语',
                  bold: true,
                  size: 32
                })
              ],
              spacing: {
                before: 200
              }
            }),
            
            new Paragraph({
              children: [
                new TextRun({
                  text: comment,
                  color: 'FF0000',
                  size: 24
                })
              ],
              alignment: AlignmentType.JUSTIFIED,
              spacing: {
                line: 480,
                after: 400
              },
              border: {
                left: {
                  style: BorderStyle.SINGLE,
                  size: 12,
                  color: 'FF0000'
                },
                right: {
                  style: BorderStyle.SINGLE,
                  size: 12,
                  color: 'FF0000'
                },
                top: {
                  style: BorderStyle.SINGLE,
                  size: 12,
                  color: 'FF0000'
                },
                bottom: {
                  style: BorderStyle.SINGLE,
                  size: 12,
                  color: 'FF0000'
                }
              },
              shading: {
                type: ShadingType.SOLID,
                color: 'FFF0F0'
              }
            }),
            
            new Paragraph({
              children: [
                new TextRun({
                  text: '原始实验报告内容',
                  bold: true,
                  size: 48
                })
              ],
              heading: HeadingLevel.HEADING_1,
              alignment: AlignmentType.CENTER,
              spacing: {
                before: 400
              }
            }),
            
            ...originalTextContent.split('\n').map(line => {
              if (line.trim()) {
                return new Paragraph({
                  children: [
                    new TextRun({
                      text: line,
                      size: 24
                    })
                  ],
                  spacing: {
                    after: 100
                  }
                });
              }
              return new Paragraph({});
            })
          ]
        }
      ]
    });
    
    const buffer = await Packer.toBuffer(doc);
    fs.writeFileSync(outputFilePath, buffer);
    console.log('生成批改后的Word文件成功:', outputFilePath);
  } catch (error) {
    console.error('生成批改后的Word文件时出错:', error);
    throw new Error('生成批改后的Word文件时出错');
  }
}

module.exports = {
  processWordFile,
  generateGradedWord
};
