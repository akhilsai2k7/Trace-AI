import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { CAMPUS_LOCATIONS } from '../data/campusLocations';
import { detectDuplicateReport, validateImageUpload } from '../lib/matchingEngine';
import type { FoundItem, ItemCategory, LostItem, VisualFingerprint } from '../types/trace';

interface ReportFormViewProps {
  mode: 'lost' | 'found';
  existingLostItems: LostItem[];
  existingFoundItems: FoundItem[];
  userUid?: string;
  userEmail?: string;
  userName?: string;
  authToken?: string | null;
  forceDemoMode: boolean;
  onSubmitLost: (item: LostItem) => Promise<void>;
  onSubmitFound: (item: FoundItem) => Promise<void>;
  onSwitchMode: (mode: 'lost' | 'found') => void;
}

const CATEGORIES: ItemCategory[] = [
  'Backpack',
  'Electronics',
  'Audio',
  'Bottle',
  'Wallet',
  'Keys',
  'ID Card',
  'Notebook',
  'Other',
];

export function ReportFormView({
  mode,
  existingLostItems,
  existingFoundItems,
  userUid,
  userEmail,
  userName,
  authToken,
  forceDemoMode,
  onSubmitLost,
  onSubmitFound,
  onSwitchMode,
}: ReportFormViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<string>('Backpack');
  const [brand, setBrand] = useState('');
  const [primaryColor, setPrimaryColor] = useState('');
  const [secondaryColor, setSecondaryColor] = useState('');
  const [description, setDescription] = useState('');
  const [distinctiveFeatures, setDistinctiveFeatures] = useState('');
  const [location, setLocation] = useState('Central Library');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('14:30');
  const [contactInfo, setContactInfo] = useState(userEmail || '');

  const [imagePreview, setImagePreview] = useState<string>('');
  const [imageMime, setImageMime] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [fingerprint, setFingerprint] = useState<VisualFingerprint | null>(null);
  const [analysisMode, setAnalysisMode] = useState<'gemini' | 'demo' | null>(null);

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [duplicateWarning, setDuplicateWarning] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string>('');

  async function runVisionAnalysis(base64Url: string, mime: string) {
    setAnalyzingImage(true);
    setErrorMsg('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/vision/analyze', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64Url,
          mimeType: mime,
          contextHint: `${itemName} ${category} ${description}`.trim(),
          forceDemo: forceDemoMode,
        }),
      });
      const data = (await res.json()) as {
        fingerprint?: VisualFingerprint;
        suggestedDescription?: string;
        mode?: 'gemini' | 'demo';
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Vision analysis failed.');
      }
      if (data.fingerprint) {
        setFingerprint(data.fingerprint);
        setAnalysisMode(data.mode || 'demo');
        if (data.fingerprint.category && CATEGORIES.includes(data.fingerprint.category as ItemCategory)) {
          setCategory(data.fingerprint.category);
        }
        if (data.fingerprint.primary_color && data.fingerprint.primary_color !== 'Unknown') {
          setPrimaryColor((prev) => prev || data.fingerprint!.primary_color);
        }
        if (data.fingerprint.secondary_color && data.fingerprint.secondary_color !== 'None') {
          setSecondaryColor((prev) => prev || data.fingerprint!.secondary_color);
        }
        if (data.fingerprint.brand && data.fingerprint.brand !== 'Unknown') {
          setBrand((prev) => prev || data.fingerprint!.brand);
        }
        if (data.suggestedDescription && !description.trim()) {
          setDescription(data.suggestedDescription);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze uploaded image.');
    } finally {
      setAnalyzingImage(false);
    }
  }

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0];
    const check = validateImageUpload({ type: file.type, size: file.size, name: file.name });
    if (!check.valid) {
      setErrorMsg(check.error || 'Invalid image file.');
      return;
    }
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setImagePreview(result);
        setImageMime(file.type);
        void runVisionAnalysis(result, file.type);
      }
    };
    reader.readAsDataURL(file);
  }

  function checkDuplicates(descValue: string) {
    if (descValue.trim().length < 10) {
      setDuplicateWarning('');
      return;
    }
    const pool =
      mode === 'lost'
        ? existingLostItems
        : existingFoundItems;
    const dup = detectDuplicateReport(
      {
        itemName: itemName || category,
        category,
        primaryColor: primaryColor || 'Unknown',
        location,
        description: descValue,
      },
      pool
    );
    if (dup.isDuplicate) {
      setDuplicateWarning(
        `Possible duplicate detected (${dup.similarity}% similarity with existing record ${dup.duplicateOfId}). Please review existing reports or add distinguishing details.`
      );
    } else {
      setDuplicateWarning('');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const resolvedName = itemName.trim() || `${primaryColor || 'Campus'} ${category}`;
    if (resolvedName.length < 2) {
      setErrorMsg('Please enter an item name.');
      return;
    }
    if (primaryColor.trim().length < 2) {
      setErrorMsg('Please specify the primary color.');
      return;
    }
    if (description.trim().length < 8) {
      setErrorMsg('Please enter a detailed description (at least 8 characters).');
      return;
    }
    if (contactInfo.trim().length < 3) {
      setErrorMsg('Please provide secure contact information.');
      return;
    }

    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const id = `${mode}-${Date.now()}`;
      if (mode === 'lost') {
        const payload: LostItem = {
          id,
          ownerId: userUid || 'demo-local-student',
          ownerName: userName || 'Campus Reporter',
          itemName: resolvedName,
          category,
          brand: brand.trim() || 'Unknown',
          primaryColor: primaryColor.trim(),
          secondaryColor: secondaryColor.trim() || 'None',
          description: description.trim(),
          distinctiveFeatures: distinctiveFeatures.trim(),
          location,
          lostDate: date,
          lostTime: time,
          imageUrl: imagePreview,
          contactInfo: contactInfo.trim(),
          visualFingerprint: fingerprint ?? undefined,
          visibility: 'campus',
          status: 'open',
          isDemo: !userUid,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await onSubmitLost(payload);
        setSuccessMsg(
          `Lost item "${resolvedName}" submitted. The 7-Agent pipeline is now scanning found reports.`
        );
      } else {
        const payload: FoundItem = {
          id,
          finderId: userUid || 'demo-local-finder',
          finderName: userName || 'Campus Finder',
          itemName: resolvedName,
          category,
          brand: brand.trim() || 'Unknown',
          primaryColor: primaryColor.trim(),
          secondaryColor: secondaryColor.trim() || 'None',
          description: description.trim(),
          distinctiveCharacteristics: distinctiveFeatures.trim(),
          location,
          foundDate: date,
          foundTime: time,
          imageUrl: imagePreview,
          contactInfo: contactInfo.trim(),
          visualFingerprint: fingerprint ?? undefined,
          visibility: 'campus',
          status: 'open',
          isDemo: !userUid,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await onSubmitFound(payload);
        setSuccessMsg(
          `Found submission "${resolvedName}" logged. Matching Agent is evaluating potential owners.`
        );
      }

      setItemName('');
      setBrand('');
      setPrimaryColor('');
      setSecondaryColor('');
      setDescription('');
      setDistinctiveFeatures('');
      setImagePreview('');
      setFingerprint(null);
      setDuplicateWarning('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {mode === 'lost' ? 'Report a Lost Item' : 'Submit a Found Item'}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {mode === 'lost'
              ? 'Upload an item photo and private identifying details to trigger multi-agent matching.'
              : 'Log a recovered item securely; private identifying traits remain hidden for owner verification.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0C1428] border border-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => onSwitchMode('lost')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'lost' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Lost Report
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('found')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'found' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Found Submission
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-sm flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {duplicateWarning && (
        <div
          role="status"
          className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-sm flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <span>{duplicateWarning}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-sm flex items-start gap-3"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Core Fields */}
        <div className="lg:col-span-7 space-y-5 p-6 rounded-xl bg-[#0C1428] border border-slate-800/90">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="itemName" className="block text-xs font-medium text-slate-300 mb-1.5">
                Item Name {mode === 'lost' ? '*' : '(or title)'}
              </label>
              <input
                id="itemName"
                type="text"
                required={mode === 'lost'}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Black Nylon Backpack"
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="category" className="block text-xs font-medium text-slate-300 mb-1.5">
                Category *
              </label>
              <select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="brand" className="block text-xs font-medium text-slate-300 mb-1.5">
                Brand
              </label>
              <input
                id="brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. NorthTrail / Unknown"
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="primaryColor" className="block text-xs font-medium text-slate-300 mb-1.5">
                Primary Color *
              </label>
              <input
                id="primaryColor"
                type="text"
                required
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                placeholder="e.g. Black"
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="secondaryColor" className="block text-xs font-medium text-slate-300 mb-1.5">
                Secondary Color
              </label>
              <input
                id="secondaryColor"
                type="text"
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value)}
                placeholder="e.g. Red"
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="description" className="block text-xs font-medium text-slate-300">
                Detailed Public Description *
              </label>
              {fingerprint && (
                <button
                  type="button"
                  onClick={() =>
                    setDescription(
                      `${fingerprint.primary_color} ${fingerprint.category.toLowerCase()} (${fingerprint.shape}) with ${fingerprint.visible_features.join(', ').toLowerCase()}.`
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Apply AI Suggestion
                </button>
              )}
            </div>
            <textarea
              id="description"
              required
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                checkDuplicates(e.target.value);
              }}
              placeholder="Describe visible characteristics, material, size, and surrounding context..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label htmlFor="distinctiveFeatures" className="block text-xs font-medium text-slate-300 mb-1.5">
              {mode === 'lost'
                ? 'Private Distinctive Features (Protected — used only by Verification Agent)'
                : 'Private Distinctive Characteristics (Hidden from public listing)'}
            </label>
            <textarea
              id="distinctiveFeatures"
              rows={2}
              value={distinctiveFeatures}
              onChange={(e) => setDistinctiveFeatures(e.target.value)}
              placeholder="Inside contents, engraved initials, sticker under flap, or hidden marks..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="location" className="block text-xs font-medium text-slate-300 mb-1.5">
                {mode === 'lost' ? 'Last Seen Location *' : 'Found Location *'}
              </label>
              <select
                id="location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              >
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.name}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="date" className="block text-xs font-medium text-slate-300 mb-1.5">
                Date *
              </label>
              <input
                id="date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="time" className="block text-xs font-medium text-slate-300 mb-1.5">
                Approximate Time *
              </label>
              <input
                id="time"
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="contactInfo" className="block text-xs font-medium text-slate-300 mb-1.5">
              {mode === 'lost' ? 'Protected Contact Information *' : 'Secure Finder / Desk Contact *'}
            </label>
            <input
              id="contactInfo"
              type="text"
              required
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="University email or campus desk reference"
              className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-5 text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 rounded-lg transition-colors cursor-pointer"
          >
            {submitting
              ? 'Submitting & Launching 7-Agent Scan...'
              : mode === 'lost'
                ? 'Submit Lost Report & Investigate'
                : 'Submit Found Item & Run Matching'}
          </button>
        </div>

        {/* Right: Image Upload + Live Visual Item Fingerprint */}
        <div className="lg:col-span-5 space-y-5">
          <div className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Item Photo &amp; Vision Analysis</h2>
              <span className="text-xs text-slate-400 font-mono">JPEG · PNG · WebP ≤ 5MB</span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`relative rounded-xl border border-dashed p-6 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-cyan-400 bg-cyan-950/20'
                  : 'border-slate-700 hover:border-cyan-500/60 bg-[#060B18]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />

              {imagePreview ? (
                <div className="relative">
                  <img
                    src={imagePreview}
                    alt="Uploaded item preview"
                    className="w-full max-h-60 object-cover rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setImagePreview('');
                      setImageMime('');
                      setFingerprint(null);
                    }}
                    aria-label="Remove uploaded image"
                    className="absolute top-2 right-2 p-1.5 rounded-md bg-slate-950/85 text-slate-200 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="py-6 space-y-2">
                  <UploadCloud className="w-8 h-8 text-cyan-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-200">
                    Drag &amp; drop item image, or click to browse
                  </p>
                  <p className="text-xs text-slate-500">
                    Vision Agent automatically extracts colors, shape, and visible traits
                  </p>
                </div>
              )}
            </div>

            {imagePreview && (
              <button
                type="button"
                disabled={analyzingImage}
                onClick={() => void runVisionAnalysis(imagePreview, imageMime || 'image/jpeg')}
                className="w-full py-2.5 px-4 text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {analyzingImage ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Vision Agent Analyzing Photo...
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    Re-Run Vision Fingerprint Extraction
                  </>
                )}
              </button>
            )}
          </div>

          {/* Extracted Visual Fingerprint */}
          <div className="p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Visual Item Fingerprint</h2>
              {analysisMode && (
                <span className="text-xs font-mono text-cyan-400">
                  {analysisMode === 'gemini' ? 'Gemini Vision' : 'Demo Mode'}
                </span>
              )}
            </div>

            {fingerprint ? (
              <pre className="text-xs font-mono text-cyan-200 bg-[#060B18] border border-slate-800 rounded-lg p-4 overflow-x-auto leading-relaxed">
                {JSON.stringify(
                  {
                    category: fingerprint.category,
                    primary_color: fingerprint.primary_color,
                    secondary_color: fingerprint.secondary_color,
                    shape: fingerprint.shape,
                    brand: fingerprint.brand,
                    visible_features: fingerprint.visible_features,
                  },
                  null,
                  2
                )}
              </pre>
            ) : (
              <p className="text-xs text-slate-400 leading-relaxed">
                Upload an image to generate a structured Visual Fingerprint JSON object (category, colors, shape, brand, and visible features).
              </p>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
