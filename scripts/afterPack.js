const fs = require('fs');
const path = require('path');

// 构建后清理不需要的文件
exports.default = async function(context) {
  const appOutDir = context.appOutDir;
  
  // 清理语言包，只保留中文和英文
  const localesPath = path.join(appOutDir, 'locales');
  if (fs.existsSync(localesPath)) {
    const localeFiles = fs.readdirSync(localesPath);
    localeFiles.forEach(file => {
      // 只保留中文和英文语言包
      if (!file.match(/^(zh-CN|zh-TW|en-US|en-GB)\.pak$/)) {
        const filePath = path.join(localesPath, file);
        fs.unlinkSync(filePath);
        console.log(`Removed unused locale: ${file}`);
      }
    });
  }
  
  // 清理其他不需要的文件
  const filesToRemove = [
    path.join(appOutDir, 'LICENSES.chromium.html'),
    path.join(appOutDir, 'LICENSE.electron.txt')
  ];
  
  filesToRemove.forEach(filePath => {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`Removed unused file: ${path.basename(filePath)}`);
    }
  });
  
  console.log('Post-build cleanup completed successfully!');
};