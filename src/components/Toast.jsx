import React, { useEffect } from 'react';
import { Info, CheckCircle, AlertCircle, X } from 'lucide-react';

export default function Toast({ toast, onClose }) {
    useEffect(() => {
        const timer = setTimeout(() => {
            onClose(toast.id);
        }, 4000);

        return () => clearTimeout(timer);
    }, [toast.id, onClose]);

    const getIcon = () => {
        switch (toast.type) {
            case 'success':
                return <CheckCircle size={18} />;
            case 'error':
                return <AlertCircle size={18} />;
            case 'info':
            default:
                return <Info size={18} />;
        }
    };

    return (
        <div className={`toast toast-${toast.type || 'info'}`}>
            {getIcon()}
            <div className="toast-content">{toast.message}</div>
            <button className="toast-close" onClick={() => onClose(toast.id)}>
                <X size={14} />
            </button>
        </div>
    );
}
