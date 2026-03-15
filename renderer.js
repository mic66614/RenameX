const fs = require('fs');
const path = require('path');
const { ipcRenderer } = require('electron');

let selectedFiles = [];
let renameHistory = [];

// 初始化事件监听
function initEventListeners() {
  // 文件选择按钮
  document.getElementById('selectFilesBtn').addEventListener('click', selectFiles);
  document.getElementById('selectFolderBtn').addEventListener('click', selectFolder);
  document.getElementById('clearFilesBtn').addEventListener('click', clearFiles);
  
  // 操作按钮
  document.getElementById('renameBtn').addEventListener('click', executeRename);
  document.getElementById('undoBtn').addEventListener('click', undoRename);
  
  // 规则输入变化时自动预览
  const ruleInputs = [
    'prefixInput', 'suffixInput', 'findInput', 'replaceInput',
    'regexInput', 'regexReplaceInput', 'startNumberInput', 'stepInput', 'digitsInput',
    'enableNumberingInput', 'extensionInput'
  ];
  ruleInputs.forEach(id => {
    document.getElementById(id).addEventListener('input', previewRename);
    document.getElementById(id).addEventListener('change', previewRename);
  });
}

// 选择文件
async function selectFiles() {
  try {
    const result = await ipcRenderer.invoke('dialog:openFile');
    if (result && result.length > 0) {
      selectedFiles = selectedFiles.concat(result);
      updateFileList();
      previewRename();
    }
  } catch (error) {
    updateStatus(`错误: ${error.message}`);
  }
}

// 选择文件夹
async function selectFolder() {
  try {
    const result = await ipcRenderer.invoke('dialog:openFolder');
    if (result && result.length > 0) {
      const folderPath = result[0];
      const files = fs.readdirSync(folderPath).filter(file => {
        const filePath = path.join(folderPath, file);
        return fs.statSync(filePath).isFile();
      }).map(file => path.join(folderPath, file));
      
      selectedFiles = selectedFiles.concat(files);
      updateFileList();
      previewRename();
    }
  } catch (error) {
    updateStatus(`错误: ${error.message}`);
  }
}

// 清空文件列表
function clearFiles() {
  selectedFiles = [];
  updateFileList();
  updatePreviewList([]);
  updateStatus('就绪');
}

// 删除单个文件
function removeFile(index) {
  selectedFiles.splice(index, 1);
  updateFileList();
  previewRename();
}

// 更新文件列表显示
function updateFileList() {
  const fileList = document.getElementById('fileList');
  if (selectedFiles.length === 0) {
    fileList.innerHTML = '<p class="text-muted">请选择文件或文件夹</p>';
    return;
  }
  
  let html = '<ul class="list-group">';
  selectedFiles.forEach((file, index) => {
    const fileName = path.basename(file);
    html += `<li class="list-group-item d-flex justify-content-between align-items-center">
              <span>${fileName}</span>
              <button type="button" class="btn btn-danger btn-sm" onclick="removeFile(${index})">删除</button>
            </li>`;
  });
  html += '</ul>';
  fileList.innerHTML = html;
}

// 将removeFile函数暴露到全局，以便在HTML中调用
window.removeFile = removeFile;

// 应用重命名规则
function applyRenameRules() {
  const prefix = document.getElementById('prefixInput').value;
  const suffix = document.getElementById('suffixInput').value;
  const find = document.getElementById('findInput').value;
  const replace = document.getElementById('replaceInput').value;
  const regex = document.getElementById('regexInput').value;
  const regexReplace = document.getElementById('regexReplaceInput').value;
  const enableNumbering = document.getElementById('enableNumberingInput').checked;
  const startNumber = parseInt(document.getElementById('startNumberInput').value) || 1;
  const step = parseInt(document.getElementById('stepInput').value) || 1;
  const digits = parseInt(document.getElementById('digitsInput').value) || 3;
  const newExtension = document.getElementById('extensionInput').value.trim();
  
  const previewResults = [];
  let currentNumber = startNumber;
  
  selectedFiles.forEach(file => {
    const dir = path.dirname(file);
    let ext = path.extname(file);
    let name = path.basename(file, ext);
    
    // 应用替换文本
    if (find) {
      name = name.replace(new RegExp(find, 'g'), replace);
    }
    
    // 应用正则表达式
    if (regex) {
      try {
        name = name.replace(new RegExp(regex, 'g'), regexReplace);
      } catch (e) {
        // 正则表达式错误，忽略
      }
    }
    
    // 应用前缀和后缀
    name = prefix + name + suffix;
    
    // 应用序号（可选）
    if (enableNumbering) {
      const numberStr = currentNumber.toString().padStart(digits, '0');
      name = name + numberStr;
      currentNumber += step;
    }
    
    // 应用新扩展名（如果有）
    if (newExtension) {
      ext = '.' + newExtension.replace(/^\./, '');
    }
    
    const newName = name + ext;
    const newPath = path.join(dir, newName);
    
    previewResults.push({
      original: file,
      new: newPath,
      originalName: path.basename(file),
      newName: newName
    });
  });
  
  return previewResults;
}

// 预览重命名效果
function previewRename() {
  if (selectedFiles.length === 0) return;
  
  const previewResults = applyRenameRules();
  updatePreviewList(previewResults);
}

// 更新预览列表
function updatePreviewList(results) {
  const previewList = document.getElementById('previewList');
  if (results.length === 0) {
    previewList.innerHTML = '<p class="text-muted">选择文件并设置规则后查看预览</p>';
    return;
  }
  
  let html = '<table class="table table-striped">';
  html += '<thead><tr><th>原文件名</th><th>新文件名</th></tr></thead>';
  html += '<tbody>';
  
  results.forEach(result => {
    html += `<tr><td>${result.originalName}</td><td>${result.newName}</td></tr>`;
  });
  
  html += '</tbody></table>';
  previewList.innerHTML = html;
}

// 执行重命名
function executeRename() {
  if (selectedFiles.length === 0) {
    updateStatus('请先选择文件');
    return;
  }
  
  const previewResults = applyRenameRules();
  const renameOperations = [];
  
  try {
    previewResults.forEach(result => {
      if (result.original !== result.new) {
        fs.renameSync(result.original, result.new);
        renameOperations.push({
          oldPath: result.original,
          newPath: result.new
        });
      }
    });
    
    if (renameOperations.length > 0) {
      renameHistory.push(renameOperations);
      selectedFiles = previewResults.map(result => result.new);
      updateFileList();
      updateStatus(`成功重命名 ${renameOperations.length} 个文件`);
    } else {
      updateStatus('没有文件需要重命名');
    }
  } catch (error) {
    updateStatus(`错误: ${error.message}`);
  }
}

// 撤销操作
function undoRename() {
  if (renameHistory.length === 0) {
    updateStatus('没有可撤销的操作');
    return;
  }
  
  const lastOperation = renameHistory.pop();
  
  try {
    lastOperation.forEach(op => {
      fs.renameSync(op.newPath, op.oldPath);
    });
    
    selectedFiles = lastOperation.map(op => op.oldPath);
    updateFileList();
    previewRename();
    updateStatus(`成功撤销 ${lastOperation.length} 个文件的重命名`);
  } catch (error) {
    updateStatus(`撤销错误: ${error.message}`);
  }
}

// 更新状态信息
function updateStatus(message) {
  document.getElementById('statusText').textContent = message;
}

// 初始化
initEventListeners();
updateStatus('就绪');