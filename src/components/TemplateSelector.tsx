import React from 'react';
import { Check } from 'lucide-react';

import type { InvoiceTemplate } from '../types/invoice';

export type { InvoiceTemplate };

interface TemplateSelectorProps {
  selectedTemplate: InvoiceTemplate;
  onTemplateChange: (template: InvoiceTemplate) => void;
  /** Small swatches in one row, for side panels. */
  compact?: boolean;
}

const templates = [
  {
    id: 'modern' as InvoiceTemplate,
    name: 'Modern',
    description: 'Tampilan premium dengan gaya dark mode yang elegan',
    preview: 'bg-slate-900',
    accent: 'bg-slate-900'
  },
  {
    id: 'professional' as InvoiceTemplate,
    name: 'Professional',
    description: 'Gaya korporat yang bersih dengan aksen biru terpercaya',
    // Swatches show the document's own colors (InvoicePreview), not the app's tokens.
    preview: 'bg-blue-700',
    accent: 'bg-blue-700'
  },
  {
    id: 'classic' as InvoiceTemplate,
    name: 'Classic',
    description: 'Formal dan tradisional dengan font serif',
    preview: 'bg-white border-2 border-gray-800',
    accent: 'bg-gray-800'
  },
  {
    id: 'minimal' as InvoiceTemplate,
    name: 'Minimal',
    description: 'Sederhana dan fokus pada kejelasan konten',
    preview: 'bg-white border border-gray-200',
    accent: 'bg-black'
  }
];

const TemplateSelector: React.FC<TemplateSelectorProps> = ({ selectedTemplate, onTemplateChange, compact = false }) => {
  if (compact) {
    return (
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Template invoice">
        {templates.map(template => {
          const active = selectedTemplate === template.id;
          return (
            <button
              type="button"
              key={template.id}
              onClick={() => onTemplateChange(template.id)}
              aria-pressed={active}
              title={template.description}
              className={`flex items-center gap-2 rounded-xl border p-1.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 ${
                active ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600' : 'border-neutral-200 bg-white hover:border-neutral-300'
              }`}
            >
              <span className={`flex h-7 w-10 shrink-0 items-center justify-center rounded-md ${template.preview}`} aria-hidden>
                <span className={`h-1 w-6 rounded ${template.accent === template.preview ? 'bg-white/70' : template.accent}`} />
              </span>
              <span className={`truncate text-xs font-medium ${active ? 'text-primary-800' : 'text-neutral-600'}`}>{template.name}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium text-neutral-700">Pilih Template Invoice</label>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {templates.map((template) => (
          <button
            type="button"
            key={template.id}
            className={`relative text-left cursor-pointer rounded-xl border-2 p-3 sm:p-4 transition-all active:scale-[0.98] ${selectedTemplate === template.id
                ? 'border-primary-600 bg-primary-50 shadow-sm'
                : 'border-neutral-200 hover:border-neutral-300'
              }`}
            onClick={() => onTemplateChange(template.id)}
          >
            {selectedTemplate === template.id && (
              <div className="absolute top-2 right-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-600">
                  <Check className="h-4 w-4 text-white" />
                </div>
              </div>
            )}

            <div className={`h-16 sm:h-20 w-full rounded-md mb-3 ${template.preview} flex items-center justify-center`}>
              <div className="text-center">
                <div className={`h-2 w-16 ${template.accent} rounded mb-2 mx-auto`}></div>
                <div className="h-1 w-12 bg-neutral-300 rounded mx-auto"></div>
              </div>
            </div>

            <h3 className="font-medium text-neutral-900">{template.name}</h3>
            <p className="hidden sm:block text-sm text-neutral-500 mt-1">{template.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

export default TemplateSelector;