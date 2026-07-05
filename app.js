// Initialize PDF.js
const pdfjsLib = window['pdfjs-dist/build/pdf'];
// Ensure the worker is configured. If loading locally fails, it falls back to the script loaded in index.html
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// DOM Elements
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const fileList = document.getElementById('file-list');
const globalActions = document.getElementById('global-actions');
const fileCountSummary = document.getElementById('file-count-summary');
const btnClearAll = document.getElementById('btn-clear-all');
const btnConvertAll = document.getElementById('btn-convert-all');
const btnDownloadAllZip = document.getElementById('btn-download-all-zip');
const toastContainer = document.getElementById('toast-container');

// State
let filesList = [];
let isProcessingQueue = false;

// Initialize Lucide Icons
lucide.createIcons();

// --- Event Listeners ---

// Drag and Drop
dropZone.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
        handleFiles(e.dataTransfer.files);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFiles(e.target.files);
    }
});

// Global Actions
btnClearAll.addEventListener('click', clearAllFiles);
btnConvertAll.addEventListener('click', convertAllFiles);
btnDownloadAllZip.addEventListener('click', downloadAllAsZip);

// --- File Handling Logic ---

function handleFiles(files) {
    let pdfCount = 0;
    
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            showToast(`檔案「${file.name}」不是 PDF 格式！`, 'error');
            continue;
        }
        
        pdfCount++;
        
        // Create file state object
        const fileId = 'file_' + Math.random().toString(36).substr(2, 9);
        const fileItem = {
            id: fileId,
            file: file,
            name: file.name,
            size: file.size,
            status: 'queued', // queued, loading, converting, completed, error
            loadProgress: 0,
            convertProgress: 0,
            totalPages: 0,
            convertedPages: 0,
            images: [], // { pageNum, dataUrl }
            zipBlob: null,
            errorMsg: ''
        };
        
        filesList.push(fileItem);
        renderFileCard(fileItem);
        
        // Start reading file (Upload/Read progress)
        readFileData(fileItem);
    }
    
    if (pdfCount > 0) {
        updateGlobalActionsUI();
        showToast(`成功新增 ${pdfCount} 個 PDF 檔案`, 'info');
    }
}

// Read file via FileReader to track load progress
function readFileData(fileItem) {
    fileItem.status = 'loading';
    updateFileCardUI(fileItem);
    
    const reader = new FileReader();
    
    reader.onprogress = (e) => {
        if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);
            fileItem.loadProgress = percent;
            updateFileCardUI(fileItem);
        }
    };
    
    reader.onload = (e) => {
        fileItem.loadProgress = 100;
        fileItem.arrayBuffer = e.target.result;
        fileItem.status = 'queued';
        updateFileCardUI(fileItem);
        
        // Trigger auto-processing queue
        processQueue();
    };
    
    reader.onerror = () => {
        fileItem.status = 'error';
        fileItem.errorMsg = '讀取檔案失敗';
        updateFileCardUI(fileItem);
        showToast(`讀取「${fileItem.name}」失敗`, 'error');
        processQueue();
    };
    
    reader.readAsArrayBuffer(fileItem.file);
}

// Queue processor to convert PDFs sequentially
async function processQueue() {
    if (isProcessingQueue) return;
    
    // Find next queued file that has loaded arrayBuffer
    const nextFile = filesList.find(f => f.status === 'queued' && f.arrayBuffer);
    
    if (!nextFile) {
        isProcessingQueue = false;
        // Check if all files are done to show global download
        checkAllCompleted();
        return;
    }
    
    isProcessingQueue = true;
    await convertPDF(nextFile);
    isProcessingQueue = false;
    
    // Process next in queue
    processQueue();
}

// Core conversion logic using PDF.js
async function convertPDF(fileItem) {
    fileItem.status = 'converting';
    updateFileCardUI(fileItem);
    
    try {
        // Load document
        const loadingTask = pdfjsLib.getDocument({
            data: fileItem.arrayBuffer,
            // Fallback parameters in case worker is blocked by CORS
            verbosity: 0
        });
        
        const pdf = await loadingTask.promise;
        fileItem.totalPages = pdf.numPages;
        updateFileCardUI(fileItem);
        
        const baseName = fileItem.name.replace(/\.[^/.]+$/, ""); // Strip extension
        
        // Render pages one by one
        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
            // Check if user cleared this file during conversion
            if (!filesList.some(f => f.id === fileItem.id)) {
                return;
            }
            
            const page = await pdf.getPage(pageNum);
            
            // Render at 2.0x scale for crisp images
            const scale = 2.0;
            const viewport = page.getViewport({ scale: scale });
            
            // Create a canvas for rendering
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            
            const renderContext = {
                canvasContext: context,
                viewport: viewport
            };
            
            await page.render(renderContext).promise;
            
            // Export to PNG
            const dataUrl = canvas.toDataURL('image/png');
            fileItem.images.push({ pageNum, dataUrl });
            
            fileItem.convertedPages = pageNum;
            fileItem.convertProgress = Math.round((pageNum / pdf.numPages) * 100);
            updateFileCardUI(fileItem);
        }
        
        // Generate ZIP file for this PDF
        await generateZipForFile(fileItem, baseName);
        
        fileItem.status = 'completed';
        updateFileCardUI(fileItem);
        renderPreviewGrid(fileItem);
        showToast(`「${fileItem.name}」轉換完成！`, 'success');
        
    } catch (err) {
        console.error(err);
        fileItem.status = 'error';
        fileItem.errorMsg = err.message || 'PDF 解析或轉換出錯';
        updateFileCardUI(fileItem);
        showToast(`轉換「${fileItem.name}」失敗：${fileItem.errorMsg}`, 'error');
    }
}

// Generate ZIP package for a single file using JSZip
async function generateZipForFile(fileItem, baseName) {
    if (fileItem.images.length <= 1) {
        // No zip needed for single page PDF
        return;
    }
    
    const zip = new JSZip();
    
    fileItem.images.forEach(img => {
        // Base64 data starts after the comma in dataURL
        const base64Data = img.dataUrl.split(',')[1];
        const fileName = `${baseName}_第${img.pageNum}頁.png`;
        zip.file(fileName, base64Data, { base64: true });
    });
    
    const blob = await zip.generateAsync({ type: 'blob' });
    fileItem.zipBlob = blob;
}

// Download PDF as zip (or single page image)
function downloadFileItem(fileItem) {
    const baseName = fileItem.name.replace(/\.[^/.]+$/, "");
    
    if (fileItem.images.length === 0) return;
    
    if (fileItem.images.length === 1) {
        // Single page: direct download PNG
        const link = document.createElement('a');
        link.href = fileItem.images[0].dataUrl;
        link.download = `${baseName}.png`;
        link.click();
        showToast(`下載「${baseName}.png」`, 'success');
    } else if (fileItem.zipBlob) {
        // Multi-page: download ZIP
        const link = document.createElement('a');
        link.href = URL.createObjectURL(fileItem.zipBlob);
        link.download = `${baseName}.zip`;
        link.click();
        showToast(`下載「${baseName}.zip」`, 'success');
        // Clean up URL object after a short delay
        setTimeout(() => URL.revokeObjectURL(link.href), 100);
    }
}

// Download a single page image
function downloadSinglePage(fileItem, pageObj) {
    const baseName = fileItem.name.replace(/\.[^/.]+$/, "");
    const link = document.createElement('a');
    link.href = pageObj.dataUrl;
    link.download = `${baseName}_第${pageObj.pageNum}頁.png`;
    link.click();
    showToast(`下載「${baseName}_第${pageObj.pageNum}頁.png」`, 'success');
}

// Convert all queued files manually (if any are pending or errored)
function convertAllFiles() {
    let triggered = false;
    filesList.forEach(fileItem => {
        if (fileItem.status === 'queued' || fileItem.status === 'error') {
            fileItem.status = 'queued';
            fileItem.convertProgress = 0;
            fileItem.convertedPages = 0;
            fileItem.images = [];
            fileItem.zipBlob = null;
            updateFileCardUI(fileItem);
            triggered = true;
        }
    });
    
    if (triggered) {
        processQueue();
    } else {
        showToast('沒有待轉換或失敗的檔案', 'info');
    }
}

// Download all completed files in a single big ZIP file
async function downloadAllAsZip() {
    const completedFiles = filesList.filter(f => f.status === 'completed' && f.images.length > 0);
    if (completedFiles.length === 0) {
        showToast('沒有已完成轉換的檔案', 'info');
        return;
    }
    
    showToast('正在打包所有檔案，請稍候...', 'info');
    
    const zip = new JSZip();
    
    completedFiles.forEach(fileItem => {
        const folderName = fileItem.name.replace(/\.[^/.]+$/, "");
        
        if (fileItem.images.length === 1) {
            const base64Data = fileItem.images[0].dataUrl.split(',')[1];
            zip.file(`${folderName}.png`, base64Data, { base64: true });
        } else {
            const folder = zip.folder(folderName);
            fileItem.images.forEach(img => {
                const base64Data = img.dataUrl.split(',')[1];
                folder.file(`${folderName}_第${img.pageNum}頁.png`, base64Data, { base64: true });
            });
        }
    });
    
    const finalBlob = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(finalBlob);
    link.download = `PDF_轉換圖片打包_${getFormattedDate()}.zip`;
    link.click();
    
    showToast('所有圖片已打包下載！', 'success');
    setTimeout(() => URL.revokeObjectURL(link.href), 100);
}

// Helper date formatter
function getFormattedDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const h = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `${y}${m}${d}_${h}${min}`;
}

// Clear all files
function clearAllFiles() {
    filesList = [];
    fileList.innerHTML = '';
    isProcessingQueue = false;
    updateGlobalActionsUI();
    showToast('已清除所有檔案', 'info');
}

// Delete individual file
function deleteFileItem(fileId) {
    filesList = filesList.filter(f => f.id !== fileId);
    const card = document.getElementById(fileId);
    if (card) {
        card.style.opacity = '0';
        card.style.transform = 'translateY(20px)';
        setTimeout(() => {
            card.remove();
            updateGlobalActionsUI();
            checkAllCompleted();
        }, 300);
    }
}

// --- UI Rendering and Updates ---

// Render file card skeleton
function renderFileCard(fileItem) {
    const card = document.createElement('div');
    card.className = 'file-card';
    card.id = fileItem.id;
    
    card.innerHTML = `
        <div class="file-header">
            <div class="file-info">
                <div class="file-icon-box">
                    <i data-lucide="file-text"></i>
                </div>
                <div class="file-name-meta">
                    <span class="file-name">${escapeHtml(fileItem.name)}</span>
                    <span class="file-meta">${formatBytes(fileItem.size)}</span>
                </div>
            </div>
            
            <div class="file-actions">
                <span class="status-badge status-queued" id="badge-${fileItem.id}">
                    等待中
                </span>
                
                <button class="btn-toggle-preview" id="toggle-${fileItem.id}" style="display: none;">
                    <i data-lucide="chevron-down" style="width: 16px; height: 16px;"></i>
                    <span>預覽</span>
                </button>
                
                <button class="btn btn-secondary btn-sm" id="download-${fileItem.id}" style="display: none;">
                    <i data-lucide="download" style="width: 14px; height: 14px;"></i>
                    下載
                </button>
                
                <button class="btn btn-danger btn-sm btn-icon" id="delete-${fileItem.id}">
                    <i data-lucide="x" style="width: 14px; height: 14px;"></i>
                </button>
            </div>
        </div>
        
        <div class="progress-section" id="progress-sec-${fileItem.id}">
            <div class="progress-label">
                <span id="progress-text-${fileItem.id}">準備中...</span>
                <span id="progress-pct-${fileItem.id}">0%</span>
            </div>
            <div class="progress-bar-wrapper">
                <div class="progress-bar" id="progress-bar-${fileItem.id}"></div>
            </div>
        </div>
        
        <div class="preview-panel" id="preview-${fileItem.id}">
            <div class="preview-grid" id="preview-grid-${fileItem.id}"></div>
        </div>
    `;
    
    fileList.appendChild(card);
    lucide.createIcons({
        attrs: {
            class: "lucide-icon"
        },
        nameAttr: "data-lucide"
    });
    
    // Add event listeners to card buttons
    document.getElementById(`delete-${fileItem.id}`).addEventListener('click', () => deleteFileItem(fileItem.id));
    
    const downloadBtn = document.getElementById(`download-${fileItem.id}`);
    downloadBtn.addEventListener('click', () => downloadFileItem(fileItem));
    
    const toggleBtn = document.getElementById(`toggle-${fileItem.id}`);
    toggleBtn.addEventListener('click', () => {
        const panel = document.getElementById(`preview-${fileItem.id}`);
        panel.classList.toggle('expanded');
        toggleBtn.classList.toggle('expanded');
    });
}

// Update file card progress & status UI
function updateFileCardUI(fileItem) {
    const card = document.getElementById(fileItem.id);
    if (!card) return;
    
    const badge = document.getElementById(`badge-${fileItem.id}`);
    const progSec = document.getElementById(`progress-sec-${fileItem.id}`);
    const progText = document.getElementById(`progress-text-${fileItem.id}`);
    const progPct = document.getElementById(`progress-pct-${fileItem.id}`);
    const progressBar = document.getElementById(`progress-bar-${fileItem.id}`);
    const downloadBtn = document.getElementById(`download-${fileItem.id}`);
    
    // Status badges rendering
    if (fileItem.status === 'loading') {
        badge.className = 'status-badge status-converting';
        badge.innerHTML = '<span class="spinner"></span> 載入檔案';
        
        progSec.style.display = 'block';
        progText.innerText = '讀取檔案中...';
        progPct.innerText = `${fileItem.loadProgress}%`;
        progressBar.style.width = `${fileItem.loadProgress}%`;
    }
    else if (fileItem.status === 'queued') {
        badge.className = 'status-badge status-queued';
        badge.innerText = '等待中';
        
        progSec.style.display = 'block';
        progText.innerText = '等待佇列轉換...';
        progPct.innerText = '0%';
        progressBar.style.width = '0%';
    }
    else if (fileItem.status === 'converting') {
        badge.className = 'status-badge status-converting';
        badge.innerHTML = '<span class="spinner"></span> 轉換中';
        
        progSec.style.display = 'block';
        
        const current = fileItem.convertedPages;
        const total = fileItem.totalPages;
        if (total > 0) {
            progText.innerText = `轉換頁面中: ${current} / ${total} 頁`;
        } else {
            progText.innerText = '載入 PDF 結構...';
        }
        
        progPct.innerText = `${fileItem.convertProgress}%`;
        progressBar.style.width = `${fileItem.convertProgress}%`;
    }
    else if (fileItem.status === 'completed') {
        badge.className = 'status-badge status-completed';
        badge.innerHTML = '<i data-lucide="check" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:2px;"></i> 已完成';
        lucide.createIcons(); // Refresh for the check icon
        
        progSec.style.display = 'none'; // Hide progress bar on success
        
        // Show download button
        downloadBtn.style.display = 'inline-flex';
        if (fileItem.images.length > 1) {
            downloadBtn.innerHTML = '<i data-lucide="archive" style="width: 14px; height: 14px;"></i> 下載 ZIP';
        } else {
            downloadBtn.innerHTML = '<i data-lucide="download" style="width: 14px; height: 14px;"></i> 下載圖片';
        }
        lucide.createIcons();
        
        // Show toggle preview button
        const toggleBtn = document.getElementById(`toggle-${fileItem.id}`);
        toggleBtn.style.display = 'inline-flex';
    }
    else if (fileItem.status === 'error') {
        badge.className = 'status-badge status-error';
        badge.innerText = '失敗';
        
        progSec.style.display = 'block';
        progText.innerText = `出錯: ${fileItem.errorMsg}`;
        progPct.innerText = '';
        progressBar.style.width = '100%';
        progressBar.style.background = 'var(--error-color)';
    }
}

// Render the grid of converted page previews
function renderPreviewGrid(fileItem) {
    const grid = document.getElementById(`preview-grid-${fileItem.id}`);
    if (!grid) return;
    
    grid.innerHTML = '';
    
    fileItem.images.forEach(img => {
        const item = document.createElement('div');
        item.className = 'preview-item';
        
        item.innerHTML = `
            <div class="preview-image-box">
                <img src="${img.dataUrl}" alt="Page ${img.pageNum}">
            </div>
            <div class="preview-meta">
                <span class="preview-page-num">第 ${img.pageNum} 頁</span>
                <button class="btn-download-page" title="下載此頁">
                    <i data-lucide="download" style="width: 14px; height: 14px;"></i>
                </button>
            </div>
        `;
        
        item.querySelector('.btn-download-page').addEventListener('click', () => {
            downloadSinglePage(fileItem, img);
        });
        
        grid.appendChild(item);
    });
    
    lucide.createIcons();
}

// Update the global action bar UI visibility and labels
function updateGlobalActionsUI() {
    const totalFiles = filesList.length;
    
    if (totalFiles > 0) {
        globalActions.classList.add('show');
        fileCountSummary.innerText = `已選擇 ${totalFiles} 個檔案`;
    } else {
        globalActions.classList.remove('show');
        btnDownloadAllZip.style.display = 'none';
    }
}

// Check if all files have finished conversion, to show "Download All Zip"
function checkAllCompleted() {
    const completedFiles = filesList.filter(f => f.status === 'completed');
    
    if (completedFiles.length > 0 && completedFiles.length === filesList.length) {
        btnDownloadAllZip.style.display = 'inline-flex';
    } else {
        btnDownloadAllZip.style.display = 'none';
    }
}

// --- Toast System ---

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle';
    if (type === 'error') iconName = 'alert-circle';
    
    toast.innerHTML = `
        <i data-lucide="${iconName}" style="width: 18px; height: 18px;"></i>
        <div class="toast-content">${escapeHtml(message)}</div>
        <button class="toast-close">&times;</button>
    `;
    
    toastContainer.appendChild(toast);
    lucide.createIcons();
    
    // Auto dismiss after 4 seconds
    const dismissTimer = setTimeout(() => {
        dismissToast(toast);
    }, 4000);
    
    toast.querySelector('.toast-close').addEventListener('click', () => {
        clearTimeout(dismissTimer);
        dismissToast(toast);
    });
}

function dismissToast(toast) {
    toast.classList.add('toast-out');
    toast.addEventListener('transitionend', () => {
        toast.remove();
    });
}

// --- Helpers ---

function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function escapeHtml(string) {
    return String(string).replace(/[&<>"']/g, function (s) {
        return {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[s];
    });
}
