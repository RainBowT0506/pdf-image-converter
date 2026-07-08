import React, { useState } from 'react';
import { FileText, ChevronDown, Download, Trash2, Check, Archive, X } from 'lucide-react';
import PreviewPanel from './PreviewPanel';

export default function FileCard({ fileItem, includeOriginalPdf, onDelete, onDownload, onDownloadPage }) {
    const [isExpanded, setIsExpanded] = useState(false);

    // Format bytes helper
    const formatBytes = (bytes, decimals = 2) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
    };

    const renderStatusBadge = () => {
        switch (fileItem.status) {
            case 'loading':
                return (
                    <span className="status-badge status-converting">
                        <span className="spinner"></span> 載入檔案
                    </span>
                );
            case 'queued':
                return (
                    <span className="status-badge status-queued">
                        等待中
                    </span>
                );
            case 'converting':
                return (
                    <span className="status-badge status-converting">
                        <span className="spinner"></span> 轉換中
                    </span>
                );
            case 'completed':
                return (
                    <span className="status-badge status-completed">
                        <Check size={12} style={{ marginRight: '2px', display: 'inline-block', verticalAlign: 'middle' }} /> 已完成
                    </span>
                );
            case 'error':
                return (
                    <span className="status-badge status-error">
                        失敗
                    </span>
                );
            default:
                return null;
        }
    };

    return (
        <div className="file-card" id={fileItem.id}>
            <div className="file-header">
                <div class="file-info">
                    <div className="file-icon-box">
                        <FileText />
                    </div>
                    <div className="file-name-meta">
                        <span className="file-name">{fileItem.name}</span>
                        <span className="file-meta">{formatBytes(fileItem.size)}</span>
                    </div>
                </div>

                <div className="file-actions">
                    {renderStatusBadge()}

                    {fileItem.status === 'completed' && (
                        <>
                            <button 
                                className={`btn-toggle-preview ${isExpanded ? 'expanded' : ''}`}
                                onClick={() => setIsExpanded(!isExpanded)}
                            >
                                <ChevronDown size={16} />
                                <span>預覽</span>
                            </button>
                            <button 
                                className="btn btn-secondary btn-sm"
                                onClick={() => onDownload(fileItem)}
                            >
                                {fileItem.images.length > 1 || includeOriginalPdf ? (
                                    <>
                                        <Archive size={14} />
                                        下載 ZIP
                                    </>
                                ) : (
                                    <>
                                        <Download size={14} />
                                        下載圖片
                                    </>
                                )}
                            </button>
                        </>
                    )}

                    <button 
                        className="btn btn-danger btn-sm btn-icon"
                        onClick={() => onDelete(fileItem.id)}
                        disabled={fileItem.status === 'converting'}
                    >
                        <X size={14} />
                    </button>
                </div>
            </div>

            {/* Progress Section */}
            {(fileItem.status === 'loading' || fileItem.status === 'queued' || fileItem.status === 'converting' || fileItem.status === 'error') && (
                <div className="progress-section">
                    <div className="progress-label">
                        <span>
                            {fileItem.status === 'loading' && '讀取檔案中...'}
                            {fileItem.status === 'queued' && '等待佇列轉換...'}
                            {fileItem.status === 'converting' && (
                                fileItem.totalPages > 0 
                                    ? `轉換頁面中: ${fileItem.convertedPages} / ${fileItem.totalPages} 頁` 
                                    : '載入 PDF 結構...'
                            )}
                            {fileItem.status === 'error' && `出錯: ${fileItem.errorMsg}`}
                        </span>
                        <span>
                            {fileItem.status === 'loading' && `${fileItem.loadProgress}%`}
                            {fileItem.status === 'queued' && '0%'}
                            {fileItem.status === 'converting' && `${fileItem.convertProgress}%`}
                            {fileItem.status === 'error' && ''}
                        </span>
                    </div>
                    <div className="progress-bar-wrapper">
                        <div 
                            className="progress-bar"
                            style={{ 
                                width: `${fileItem.status === 'loading' ? fileItem.loadProgress : fileItem.status === 'converting' ? fileItem.convertProgress : fileItem.status === 'error' ? 100 : 0}%`,
                                background: fileItem.status === 'error' ? 'var(--error-color)' : undefined
                            }}
                        ></div>
                    </div>
                </div>
            )}

            {/* Preview Grid */}
            <PreviewPanel 
                fileItem={fileItem} 
                isExpanded={isExpanded} 
                onDownloadPage={onDownloadPage} 
            />
        </div>
    );
}
