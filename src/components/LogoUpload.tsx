import React, { useId, useState, useRef } from 'react';
import { X, Image } from 'lucide-react';
import { labelClasses, Spinner } from './ui';
import { useToast } from '../context/ToastContext';
import { resizeImageToDataUrl } from '../utils/image';
import { useImageSrc } from '../hooks/useImageSrc';

/** Wording of an image upload; the defaults are for the business logo. */
export interface ImageUploadTexts {
  label: string;
  /** Image name in messages, e.g. "logo". */
  noun: string;
  note: string;
}

const LOGO_TEXTS: ImageUploadTexts = {
  label: 'Logo Bisnis',
  noun: 'logo',
  note: 'Logo otomatis dikecilkan (maks. 512px) agar invoice tetap ringan.',
};

interface LogoUploadProps {
  currentLogo?: string;
  onLogoChange: (logoUrl: string) => void;
  onLogoRemove: () => void;
  texts?: ImageUploadTexts;
  /** Largest side and size of the stored image; the logo's limits by default. */
  maxSize?: number;
  maxBytes?: number;
}

/** Upload of an image stored with the workspace: the logo, the QRIS code, the signature or the stamp. */
const LogoUpload: React.FC<LogoUploadProps> = ({ currentLogo, onLogoChange, onLogoRemove, texts = LOGO_TEXTS, maxSize, maxBytes }) => {
  const labelId = useId();
  const hintId = useId();
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const logoSrc = useImageSrc(currentLogo);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (PNG, JPG, SVG).', 'error');
      return;
    }

    if (file.size > 10 * 1024 * 1024) { // 10MB; resized before saving
      showToast(`Ukuran file ${texts.noun} maksimal 10MB.`, 'error');
      return;
    }

    setUploading(true);
    resizeImageToDataUrl(file, maxSize, maxBytes)
      .then(onLogoChange)
      .catch((err: Error) => showToast(err.message || `Gambar ${texts.noun} gagal diproses.`, 'error'))
      .finally(() => {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      });
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="space-y-4">
      <p id={labelId} className={labelClasses}>{texts.label}</p>
      
      {currentLogo ? (
        <div className="relative inline-block">
          <img 
            src={logoSrc || undefined}
            alt={texts.label} 
            className="h-20 w-auto max-w-xs object-contain border border-neutral-300 rounded-lg"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              target.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgdmlld0JveD0iMCAwIDEwMCAxMDAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIiBmaWxsPSIjRjNGNEY2Ii8+CjxwYXRoIGQ9Ik0zNSA2NUw1MCA0NUw2NSA2NUgzNVoiIGZpbGw9IiM5Q0EzQUYiLz4KPGNpcmNsZSBjeD0iNDAiIGN5PSIzNSIgcj0iNSIgZmlsbD0iIzlDQTNBRiIvPgo8L3N2Zz4K';
            }}
          />
          <button
            type="button"
            onClick={onLogoRemove}
            aria-label={`Hapus ${texts.noun}`}
            title={`Hapus ${texts.noun}`}
            className="absolute -top-2 -right-2 bg-danger-500 text-white rounded-full p-1 hover:bg-danger-600"
          >
            <X size={12} />
          </button>
        </div>
      ) : (
        <div
          className={`relative border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
            dragActive ? 'border-primary-500 bg-primary-50' : 'border-neutral-300 hover:border-neutral-400'
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={onButtonClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onButtonClick();
            }
          }}
          role="button"
          tabIndex={0}
          aria-labelledby={labelId}
          aria-describedby={hintId}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept="image/*"
            onChange={handleChange}
            tabIndex={-1}
            aria-hidden
          />
          
          {uploading ? (
            <div className="flex flex-col items-center">
              <Spinner className="h-8 w-8 text-primary-700" />
              <p className="mt-2 text-sm text-neutral-600">Memproses {texts.noun}…</p>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <Image className="h-12 w-12 text-neutral-400 mb-2" />
              <p className="text-sm text-neutral-600">
                <span className="font-medium text-primary-700">Klik untuk unggah</span> atau seret ke sini
              </p>
              <p id={hintId} className="text-xs text-neutral-500 mt-1">PNG, JPG, SVG hingga 10MB</p>
            </div>
          )}
        </div>
      )}
      
      <div className="text-xs text-neutral-500">
        {texts.note}
      </div>
    </div>
  );
};

export default LogoUpload;