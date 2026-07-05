import React from 'react';
import { Download } from 'lucide-react';

export default function PreviewPanel({ fileItem, isExpanded, onDownloadPage }) {
    if (!isExpanded) return null;

    return (
        <div className="preview-panel expanded">
            <div className="preview-grid">
                {fileItem.images.map((img) => (
                    <div className="preview-item" key={img.pageNum}>
                        <div className="preview-image-box">
                            <img src={img.dataUrl} alt={`Page ${img.pageNum}`} />
                        </div>
                        <div className="preview-meta">
                            <span className="preview-page-num">第 {img.pageNum} 頁</span>
                            <button 
                                className="btn-download-page" 
                                title="下載此頁"
                                onClick={() => onDownloadPage(fileItem, img)}
                            >
                                <Download size={14} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
