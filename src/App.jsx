import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import { FileImage, Trash2, Play, Archive, Check } from 'lucide-react';

import './App.css';
import DropZone from './components/DropZone';
import FileCard from './components/FileCard';
import Toast from './components/Toast';

// Configure PDF.js Worker using Vite's static asset URL resolver
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export default function App() {
    const [files, setFiles] = useState([]);
    const [toasts, setToasts] = useState([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isPackaging, setIsPackaging] = useState(false);
    const [packagingProgress, setPackagingProgress] = useState(0);
    const [packagingStatus, setPackagingStatus] = useState('');
    const [includeOriginalPdf, setIncludeOriginalPdf] = useState(false);
    
    // Use ref to keep track of the latest files state for the background processor
    const filesRef = useRef([]);
    filesRef.current = files;

    const showToast = useCallback((message, type = 'info') => {
        const id = 'toast_' + Math.random().toString(36).substr(2, 9);
        setToasts(prev => [...prev, { id, message, type }]);
    }, []);

    const removeToast = useCallback((id) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, []);

    // Helper: update a file's state by ID
    const updateFileState = useCallback((id, updates) => {
        setFiles(prev => prev.map(f => {
            if (f.id === id) {
                return { ...f, ...updates };
            }
            return f;
        }));
    }, []);

    // Queue runner to convert queued PDFs sequentially
    const runQueue = useCallback(async () => {
        if (isProcessing) return;

        // Find next queued file with loaded arrayBuffer
        const nextFile = filesRef.current.find(f => f.status === 'queued' && f.arrayBuffer);
        
        if (!nextFile) {
            setIsProcessing(false);
            return;
        }

        setIsProcessing(true);
        updateFileState(nextFile.id, { status: 'converting' });

        try {
            const loadingTask = pdfjsLib.getDocument({
                data: nextFile.arrayBuffer.slice(0),
                verbosity: 0
            });

            const pdf = await loadingTask.promise;
            updateFileState(nextFile.id, { totalPages: pdf.numPages });

            const baseName = nextFile.name.replace(/\.[^/.]+$/, "");
            const tempImages = [];

            for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
                // Check if file was deleted during conversion
                if (!filesRef.current.some(f => f.id === nextFile.id)) {
                    setIsProcessing(false);
                    // Trigger queue in case other files are waiting
                    setTimeout(runQueue, 50);
                    return;
                }

                const page = await pdf.getPage(pageNum);
                const scale = 2.0; // Render at 2.0x for high resolution
                const viewport = page.getViewport({ scale });

                const canvas = document.createElement('canvas');
                const context = canvas.getContext('2d');
                canvas.height = viewport.height;
                canvas.width = viewport.width;

                await page.render({
                    canvasContext: context,
                    viewport: viewport
                }).promise;

                const dataUrl = canvas.toDataURL('image/png');
                tempImages.push({ pageNum, dataUrl });

                // Update conversion progress
                updateFileState(nextFile.id, {
                    convertedPages: pageNum,
                    convertProgress: Math.round((pageNum / pdf.numPages) * 100),
                    images: [...tempImages]
                });
            }

            updateFileState(nextFile.id, {
                status: 'completed'
            });
            showToast(`「${nextFile.name}」轉換完成！`, 'success');

        } catch (err) {
            console.error(err);
            updateFileState(nextFile.id, {
                status: 'error',
                errorMsg: err.message || 'PDF 解析或轉換出錯'
            });
            showToast(`轉換「${nextFile.name}」失敗`, 'error');
        } finally {
            setIsProcessing(false);
            // Run next item in queue
            setTimeout(runQueue, 50);
        }
    }, [isProcessing, updateFileState, showToast]);

    // Monitor for changes in files array to run queue
    useEffect(() => {
        const hasQueued = files.some(f => f.status === 'queued' && f.arrayBuffer);
        if (hasQueued && !isProcessing) {
            runQueue();
        }
    }, [files, isProcessing, runQueue]);

    const handleFilesAdded = (filesList) => {
        let pdfCount = 0;
        const newFiles = [];

        for (let i = 0; i < filesList.length; i++) {
            const file = filesList[i];
            if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
                showToast(`檔案「${file.name}」不是 PDF 格式！`, 'error');
                continue;
            }

            pdfCount++;
            const fileId = 'file_' + Math.random().toString(36).substr(2, 9);
            
            const fileItem = {
                id: fileId,
                file: file,
                name: file.name,
                size: file.size,
                status: 'loading', // loading, queued, converting, completed, error
                loadProgress: 0,
                convertProgress: 0,
                totalPages: 0,
                convertedPages: 0,
                images: [],
                zipBlob: null,
                errorMsg: ''
            };

            newFiles.push(fileItem);
        }

        if (newFiles.length > 0) {
            setFiles(prev => [...prev, ...newFiles]);
            showToast(`成功新增 ${pdfCount} 個 PDF 檔案`, 'info');

            // Load each file's ArrayBuffer with FileReader
            newFiles.forEach(fileItem => {
                const reader = new FileReader();

                reader.onprogress = (e) => {
                    if (e.lengthComputable) {
                        const percent = Math.round((e.loaded / e.total) * 100);
                        updateFileState(fileItem.id, { loadProgress: percent });
                    }
                };

                reader.onload = (e) => {
                    updateFileState(fileItem.id, {
                        loadProgress: 100,
                        arrayBuffer: e.target.result,
                        status: 'queued'
                    });
                };

                reader.onerror = () => {
                    updateFileState(fileItem.id, {
                        status: 'error',
                        errorMsg: '讀取檔案失敗'
                    });
                    showToast(`讀取「${fileItem.name}」失敗`, 'error');
                };

                reader.readAsArrayBuffer(fileItem.file);
            });
        }
    };

    const handleDeleteFile = (id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
        showToast('已移除檔案', 'info');
    };

    const handleClearAll = () => {
        setFiles([]);
        showToast('已清除所有檔案', 'info');
    };

    const handleConvertAll = () => {
        let triggered = false;
        setFiles(prev => prev.map(f => {
            if (f.status === 'queued' || f.status === 'error') {
                triggered = true;
                return {
                    ...f,
                    status: 'queued',
                    convertProgress: 0,
                    convertedPages: 0,
                    images: [],
                    zipBlob: null
                };
            }
            return f;
        }));

        if (triggered) {
            showToast('開始手動重新轉換佇列', 'info');
        } else {
            showToast('沒有待轉換或失敗的檔案', 'info');
        }
    };

    const handleDownloadFile = async (fileItem) => {
        const baseName = fileItem.name.replace(/\.[^/.]+$/, "");

        if (fileItem.images.length === 0) return;

        if (fileItem.images.length === 1 && !includeOriginalPdf) {
            const link = document.createElement('a');
            link.href = fileItem.images[0].dataUrl;
            link.download = `${baseName}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showToast(`下載「${baseName}.png」`, 'success');
        } else {
            try {
                setIsPackaging(true);
                setPackagingProgress(0);
                setPackagingStatus(`正在打包「${fileItem.name}」...`);

                const zip = new JSZip();
                
                // Add images
                fileItem.images.forEach(img => {
                    const imgName = fileItem.images.length === 1
                        ? `${baseName}.png`
                        : `${baseName}_第${img.pageNum}頁.png`;
                    const base64Data = img.dataUrl.split(',')[1];
                    zip.file(imgName, base64Data, { base64: true });
                });

                // Add original PDF file
                if (includeOriginalPdf && fileItem.file) {
                    zip.file(fileItem.name, fileItem.file);
                }

                const zipBlob = await zip.generateAsync({ type: 'blob' }, (metadata) => {
                    setPackagingProgress(Math.round(metadata.percent));
                    if (metadata.currentFile) {
                        setPackagingStatus(`正在封裝: ${metadata.currentFile}`);
                    } else {
                        setPackagingStatus(`正在生成壓縮檔: ${Math.round(metadata.percent)}%`);
                    }
                });

                const link = document.createElement('a');
                link.href = URL.createObjectURL(zipBlob);
                link.download = `${baseName}.zip`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                showToast(`下載「${baseName}.zip」`, 'success');
                setTimeout(() => URL.revokeObjectURL(link.href), 100);
            } catch (error) {
                console.error(error);
                showToast(`打包下載「${fileItem.name}」失敗: ${error.message || error}`, 'error');
            } finally {
                setIsPackaging(false);
            }
        }
    };

    const handleDownloadPage = (fileItem, pageObj) => {
        const baseName = fileItem.name.replace(/\.[^/.]+$/, "");
        const link = document.createElement('a');
        link.href = pageObj.dataUrl;
        link.download = `${baseName}_第${pageObj.pageNum}頁.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast(`下載「${baseName}_第${pageObj.pageNum}頁.png」`, 'success');
    };

    const handleDownloadAllAsZip = async () => {
        try {
            const completedFiles = files.filter(f => f.status === 'completed' && f.images.length > 0);
            if (completedFiles.length === 0) {
                showToast('沒有已完成轉換的檔案', 'info');
                return;
            }

            setIsPackaging(true);
            setPackagingProgress(0);
            setPackagingStatus('正在初始化壓縮打包作業...');

            const zip = new JSZip();

            completedFiles.forEach(fileItem => {
                const folderName = fileItem.name.replace(/\.[^/.]+$/, "");

                if (fileItem.images.length === 1 && !includeOriginalPdf) {
                    const base64Data = fileItem.images[0].dataUrl.split(',')[1];
                    zip.file(`${folderName}.png`, base64Data, { base64: true });
                } else {
                    const folder = zip.folder(folderName);
                    
                    // Add images
                    fileItem.images.forEach(img => {
                        const imgName = fileItem.images.length === 1
                            ? `${folderName}.png`
                            : `${folderName}_第${img.pageNum}頁.png`;
                        const base64Data = img.dataUrl.split(',')[1];
                        folder.file(imgName, base64Data, { base64: true });
                    });

                    // Add original PDF file
                    if (includeOriginalPdf && fileItem.file) {
                        folder.file(fileItem.name, fileItem.file);
                    }
                }
            });

            const finalBlob = await zip.generateAsync({ type: 'blob' }, (metadata) => {
                setPackagingProgress(Math.round(metadata.percent));
                if (metadata.currentFile) {
                    setPackagingStatus(`正在封裝: ${metadata.currentFile}`);
                } else {
                    setPackagingStatus(`正在生成壓縮檔: ${Math.round(metadata.percent)}%`);
                }
            });

            const link = document.createElement('a');
            link.href = URL.createObjectURL(finalBlob);
            
            const now = new Date();
            const y = now.getFullYear();
            const m = String(now.getMonth() + 1).padStart(2, '0');
            const d = String(now.getDate()).padStart(2, '0');
            const h = String(now.getHours()).padStart(2, '0');
            const min = String(now.getMinutes()).padStart(2, '0');
            const dateStr = `${y}${m}${d}_${h}${min}`;

            link.download = `PDF_轉換圖片打包_${dateStr}.zip`;
            
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            showToast('所有圖片已打包下載！', 'success');
            setTimeout(() => URL.revokeObjectURL(link.href), 100);
        } catch (error) {
            console.error(error);
            showToast(`打包下載失敗: ${error.message || error}`, 'error');
        } finally {
            setIsPackaging(false);
        }
    };

    // Check if all files are complete
    const completedCount = files.filter(f => f.status === 'completed').length;
    const allCompleted = files.length > 0 && completedCount === files.length;

    return (
        <div className="container">
            {/* Header */}
            <header>
                <div className="logo-container">
                    <div className="logo-icon">
                        <FileImage size={24} />
                    </div>
                </div>
                <h1>PDF 轉圖片工具</h1>
                <p>純瀏覽器端安全轉換，檔案不傳送至伺服器，保障隱私</p>
            </header>

            {/* Main Area */}
            <main className="glass-card">
                <DropZone onFilesAdded={handleFilesAdded} />

                {/* Global Actions */}
                <div className={`global-actions ${files.length > 0 ? 'show' : ''}`}>
                    <div className="actions-left">
                        <span className="files-selected-count">已選擇 {files.length} 個檔案</span>
                        <label className="checkbox-label">
                            <input 
                                type="checkbox" 
                                checked={includeOriginalPdf} 
                                onChange={(e) => setIncludeOriginalPdf(e.target.checked)} 
                            />
                            <span>下載 ZIP 時附上 PDF 原檔</span>
                        </label>
                    </div>
                    <div className="actions-right">
                        <button className="btn btn-secondary btn-sm" onClick={handleClearAll}>
                            清除全部
                        </button>
                        <button className="btn btn-primary btn-sm" onClick={handleConvertAll} disabled={isProcessing}>
                            全部轉換
                        </button>
                        {completedCount > 0 && (
                            <button className="btn btn-primary btn-sm" onClick={handleDownloadAllAsZip}>
                                打包下載全部已完成 ({completedCount}) (.zip)
                            </button>
                        )}
                    </div>
                </div>

                {/* File List */}
                <div className="file-list-container">
                    {files.map(fileItem => (
                        <FileCard 
                            key={fileItem.id}
                            fileItem={fileItem}
                            includeOriginalPdf={includeOriginalPdf}
                            onDelete={handleDeleteFile}
                            onDownload={handleDownloadFile}
                            onDownloadPage={handleDownloadPage}
                        />
                    ))}
                </div>
            </main>

            {/* Footer */}
            <footer>
                <p>Made with ❤️ &nbsp;|&nbsp; 完全在您的瀏覽器中運行</p>
            </footer>

            {/* Toast Container */}
            <div className="toast-container">
                {toasts.map(toast => (
                    <Toast 
                        key={toast.id}
                        toast={toast}
                        onClose={removeToast}
                    />
                ))}
            </div>

            {/* Packaging Progress Overlay */}
            {isPackaging && (
                <div className="packaging-overlay">
                    <div className="packaging-card">
                        <div className="packaging-icon-box">
                            <Archive size={32} />
                        </div>
                        <h2>正在打包壓縮檔...</h2>
                        <p>{packagingStatus}</p>
                        
                        <div className="packaging-progress-info">
                            <span>打包進度</span>
                            <span className="packaging-percent">{packagingProgress}%</span>
                        </div>
                        
                        <div className="packaging-bar-container">
                            <div 
                                className="packaging-bar" 
                                style={{ width: `${packagingProgress}%` }}
                            ></div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
