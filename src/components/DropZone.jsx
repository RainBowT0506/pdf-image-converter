import React, { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

export default function DropZone({ onFilesAdded }) {
    const [isDragOver, setIsDragOver] = useState(false);
    const fileInputRef = useRef(null);

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragOver(true);
    };

    const handleDragLeave = () => {
        setIsDragOver(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onFilesAdded(e.dataTransfer.files);
        }
    };

    const handleFileChange = (e) => {
        if (e.target.files && e.target.files.length > 0) {
            onFilesAdded(e.target.files);
            // Clear value so the same file can be selected again
            e.target.value = null;
        }
    };

    const handleClick = () => {
        fileInputRef.current.click();
    };

    return (
        <div 
            className={`upload-zone ${isDragOver ? 'dragover' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={handleClick}
        >
            <input 
                type="file" 
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="application/pdf"
                multiple
            />
            <div className="upload-icon-wrapper">
                <UploadCloud size={32} />
            </div>
            <h3>拖曳 PDF 檔案至此處</h3>
            <p>或者點擊此區域瀏覽並選擇多個 PDF 檔案</p>
        </div>
    );
}
