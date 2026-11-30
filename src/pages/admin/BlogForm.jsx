import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import api from '../../api/api';
import {
    ArrowLeft, Save, Eye, Edit3, Image as ImageIcon,
    Tag, Globe, Clock, User, Check, Loader2, Upload,
    Sparkles, Bold, List, Quote, AlertCircle, Plus, Trash2
} from 'lucide-react';
import ImageKitUpload from '../../components/common/ImageKitUpload';

const REMOTE_SERVER_ORIGIN = 'https://server-pevq.onrender.com';
const IK_PUBLIC_KEY = 'public_4c8twCaRhq67pmSzubBwraeuJvQ=';

const slugifyHeading = (text = '') =>
    String(text)
        .toLowerCase()
        .replace(/<[^>]+>/g, '')
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');

function transformPreviewBlogContent(rawHtml = '', structuredFaqs = []) {
    if (!rawHtml && (!Array.isArray(structuredFaqs) || structuredFaqs.length === 0)) {
        return { html: '', toc: [], disclaimer: '' };
    }

    let cleaned = String(rawHtml || '')
        .replace(/<\/p>\s*(?:<br\s*\/?>\s*)+/gi, '</p>\n')
        .replace(/<\/h([1-6])>\s*(?:<br\s*\/?>\s*)+/gi, '</h$1>\n')
        .replace(/(?:<br\s*\/?>\s*)+<h([1-6])/gi, '<h$1');

    let disclaimer = '';
    cleaned = cleaned.replace(
        /<p>\s*<strong>\s*Medical disclaimer:\s*<\/strong>([\s\S]*?)<\/p>/i,
        (_, text) => {
            disclaimer = text.trim();
            return '';
        }
    );

    const validStructuredFaqs = Array.isArray(structuredFaqs)
        ? structuredFaqs.filter((f) => f && f.question && String(f.question).trim() && f.answer && String(f.answer).trim())
        : [];

    const faqSplitRegex = /<h[23][^>]*>\s*Frequently Asked Questions(?:\s*\(FAQs?\))?\s*<\/h[23]>/i;
    if (validStructuredFaqs.length > 0) {
        const beforeFaq = faqSplitRegex.test(cleaned) ? cleaned.split(faqSplitRegex)[0] : cleaned;
        const detailsHtml = validStructuredFaqs
            .map(
                (item, idx) => `
<details ${idx === 0 ? 'open' : ''} class="ksv-faq-item">
  <summary class="ksv-faq-summary">
    <span>${item.question}</span>
    <svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
  </summary>
  <div class="ksv-faq-body">
    <p>${item.answer}</p>
  </div>
</details>`
            )
            .join('\n');

        cleaned = `${beforeFaq}\n<h2>Frequently Asked Questions</h2>\n<div class="faq-accordions">${detailsHtml}</div>`;
    } else if (faqSplitRegex.test(cleaned)) {
        const parts = cleaned.split(faqSplitRegex);
        const beforeFaq = parts[0];
        const faqRaw = parts.slice(1).join('');

        const faqItems = [];
        const qaStrongRegex = /<p[^>]*>\s*<strong>\s*(?:\d+\.\s*)?([\s\S]*?)<\/strong>\s*<\/p>\s*<p[^>]*>([\s\S]*?)<\/p>/gi;
        let match;
        while ((match = qaStrongRegex.exec(faqRaw)) !== null) {
            faqItems.push({
                q: match[1].replace(/<[^>]+>/g, '').trim(),
                a: match[2].trim()
            });
        }

        if (faqItems.length === 0) {
            const qaH3Regex = /<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/gi;
            while ((match = qaH3Regex.exec(faqRaw)) !== null) {
                faqItems.push({
                    q: match[1].replace(/<[^>]+>/g, '').trim(),
                    a: match[2].trim()
                });
            }
        }

        if (faqItems.length > 0) {
            const detailsHtml = faqItems
                .map(
                    (item, idx) => `
<details ${idx === 0 ? 'open' : ''} class="ksv-faq-item">
  <summary class="ksv-faq-summary">
    <span>${item.q}</span>
    <svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
  </summary>
  <div class="ksv-faq-body">
    <p>${item.a}</p>
  </div>
</details>`
                )
                .join('\n');

            cleaned = `${beforeFaq}\n<h2>Frequently Asked Questions</h2>\n<div class="faq-accordions">${detailsHtml}</div>`;
        }
    }

    cleaned = cleaned.replace(
        /(?:<p>\s*[•·]\s*[\s\S]*?<\/p>\s*)+/gi,
        (block) => {
            const items = [];
            const itemRe = /<p>\s*[•·]\s*([\s\S]*?)<\/p>/gi;
            let m;
            while ((m = itemRe.exec(block)) !== null) {
                items.push(`<li>${m[1].trim()}</li>`);
            }
            return items.length > 0 ? `<ul>\n${items.join('\n')}\n</ul>\n` : block;
        }
    );

    cleaned = cleaned.replace(
        /(?:<p>\s*\d+\.\s+[\s\S]*?<\/p>\s*){2,}/gi,
        (block) => {
            const items = [];
            const itemRe = /<p>\s*\d+\.\s+([\s\S]*?)<\/p>/gi;
            let m;
            while ((m = itemRe.exec(block)) !== null) {
                items.push(`<li>${m[1].trim()}</li>`);
            }
            return items.length > 0 ? `<ol>\n${items.join('\n')}\n</ol>\n` : block;
        }
    );

    cleaned = cleaned.replace(/<table(?![^>]*class=)/gi, '<table class="tbl"');

    const toc = [];
    let h2Index = 0;
    cleaned = cleaned.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/gi, (full, attrs, inner) => {
        const plainTitle = inner.replace(/<[^>]+>/g, '').trim();
        if (!plainTitle) return full;
        h2Index++;
        const idMatch = attrs.match(/id=["']([^"']+)["']/i);
        const id = idMatch ? idMatch[1] : `${slugifyHeading(plainTitle) || 'section'}-${h2Index}`;
        toc.push({ id, title: plainTitle });
        if (idMatch) return full;
        return `<h2 id="${id}"${attrs}>${inner}</h2>`;
    });

    return { html: cleaned, toc, disclaimer };
}

async function uploadImageUniversal(file) {
    // 1. Primary: Direct upload to ImageKit CDN using Render server's real NTP clock auth
    try {
        let authRes;
        try {
            authRes = await fetch(`${REMOTE_SERVER_ORIGIN}/api/imagekit/auth`);
        } catch {
            authRes = null;
        }
        if (!authRes || !authRes.ok) {
            const { data } = await api.get('/imagekit/auth');
            authRes = { ok: true, json: async () => data };
        }
        const auth = await authRes.json();
        if (auth && auth.signature && auth.token && auth.expire) {
            const ikForm = new FormData();
            ikForm.append('file', file);
            ikForm.append('fileName', file.name || `blog-image-${Date.now()}.jpg`);
            ikForm.append('publicKey', IK_PUBLIC_KEY);
            ikForm.append('signature', auth.signature);
            ikForm.append('expire', String(auth.expire));
            ikForm.append('token', auth.token);
            ikForm.append('folder', '/ksv-blogs');

            const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
                method: 'POST',
                body: ikForm
            });
            if (uploadRes.ok) {
                const ikData = await uploadRes.json();
                if (ikData && ikData.url) {
                    return ikData.url;
                }
            }
        }
    } catch (e) {
        console.warn('Direct ImageKit upload fallback:', e.message);
    }

    // 2. Fallback: Backend /api/upload endpoint
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await api.post('/upload', formData);
    const rawUrl = data?.imageUrl || data?.url || data;
    if (typeof rawUrl === 'string' && rawUrl.startsWith('/uploads/')) {
        return `${REMOTE_SERVER_ORIGIN}${rawUrl}`;
    }
    return rawUrl;
}

const BlogForm = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const isEditMode = Boolean(id);

    const [loading, setLoading] = useState(isEditMode);
    const [submitting, setSubmitting] = useState(false);
    const [activeTab, setActiveTab] = useState('edit'); // 'edit' or 'preview'
    const [uploadingImage, setUploadingImage] = useState(false);
    const [statusError, setStatusError] = useState('');
    const [statusSuccess, setStatusSuccess] = useState('');

    // Form state
    const [title, setTitle] = useState('');
    const [slug, setSlug] = useState('');
    const [autoSlug, setAutoSlug] = useState(true);
    const [excerpt, setExcerpt] = useState('');
    const [content, setContent] = useState('');
    const [coverImage, setCoverImage] = useState('');
    const [coverImageAlt, setCoverImageAlt] = useState('');
    const [blogImages, setBlogImages] = useState([]);
    const [inlineImgUrl, setInlineImgUrl] = useState('');
    const [inlineImgAlt, setInlineImgAlt] = useState('');
    const [inlineImgCaption, setInlineImgCaption] = useState('');
    const [uploadingInlineImg, setUploadingInlineImg] = useState(false);
    const [uploadingGalleryIdx, setUploadingGalleryIdx] = useState(null);
    const [category, setCategory] = useState('Ayurveda Care');
    const [customCategory, setCustomCategory] = useState('');
    const [author, setAuthor] = useState('Dr. Karan Singh Vaidh');
    const [readTime, setReadTime] = useState('5 min read');
    const [tags, setTags] = useState('Asthma, Ayurveda, Wellness');
    const [isPublished, setIsPublished] = useState(true);
    const [isFeatured, setIsFeatured] = useState(false);
    const [metaTitle, setMetaTitle] = useState('');
    const [metaDescription, setMetaDescription] = useState('');
    const [keywords, setKeywords] = useState('Ayurveda, Health Care, Chronic Disease Care');
    const [customSchema, setCustomSchema] = useState('');
    const [faqs, setFaqs] = useState([{ question: '', answer: '' }]);

    const categoriesList = [
        'Ayurveda Care',
        'Asthma Care',
        'Hypertension',
        'Kidney Stone',
        'Gall Bladder Care',
        'Piles Care',
        'Diabetes Care',
        'Skin & Allergy',
        'Digestive Care',
        'General Wellness',
        'Custom'
    ];

    useEffect(() => {
        if (isEditMode) {
            fetchBlogDetails();
        }
    }, [id]);

    const fetchBlogDetails = async () => {
        try {
            setLoading(true);
            const { data } = await api.get(`/blogs/${id}`);
            const blog = data.blog;

            setTitle(blog.title || '');
            setSlug(blog.slug || '');
            setAutoSlug(false);
            setExcerpt(blog.excerpt || '');
            setContent(blog.content || '');
            setCoverImage(blog.coverImage || '');
            setCoverImageAlt(blog.coverImageAlt || blog.title || '');
            setBlogImages(Array.isArray(blog.images) ? blog.images : []);
            setAuthor(blog.author || 'Dr. Karan Singh Vaidh');
            setReadTime(blog.readTime || '5 min read');
            setIsPublished(blog.isPublished !== undefined ? blog.isPublished : true);
            setIsFeatured(blog.isFeatured || false);
            setMetaTitle(blog.metaTitle || '');
            setMetaDescription(blog.metaDescription || '');
            setCustomSchema(blog.customSchema || '');
            if (Array.isArray(blog.faqs) && blog.faqs.length > 0) {
                setFaqs(blog.faqs.map((f) => ({ question: f.question || '', answer: f.answer || '' })));
            } else {
                const rawHtml = String(blog.content || '');
                const faqSplitRegex = /<h[23][^>]*>\s*Frequently Asked Questions(?:\s*\(FAQs?\))?\s*<\/h[23]>/i;
                const extracted = [];
                if (faqSplitRegex.test(rawHtml)) {
                    const faqSection = rawHtml.split(faqSplitRegex).slice(1).join('');
                    let m;
                    const re1 = /<p[^>]*>\s*<strong>\s*(?:\d+\.\s*)?([\s\S]*?)<\/strong>\s*<\/p>\s*<p[^>]*>([\s\S]*?)<\/p>/gi;
                    while ((m = re1.exec(faqSection)) !== null) {
                        extracted.push({
                            question: m[1].replace(/<[^>]+>/g, '').trim(),
                            answer: m[2].replace(/<[^>]+>/g, '').trim()
                        });
                    }
                    if (extracted.length === 0) {
                        const re2 = /<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/gi;
                        while ((m = re2.exec(faqSection)) !== null) {
                            extracted.push({
                                question: m[1].replace(/<[^>]+>/g, '').trim(),
                                answer: m[2].replace(/<[^>]+>/g, '').trim()
                            });
                        }
                    }
                }
                setFaqs(extracted.length > 0 ? extracted : [{ question: '', answer: '' }]);
            }

            if (blog.tags && Array.isArray(blog.tags)) {
                setTags(blog.tags.join(', '));
            }

            if (blog.keywords && Array.isArray(blog.keywords)) {
                setKeywords(blog.keywords.join(', '));
            }

            if (categoriesList.includes(blog.category)) {
                setCategory(blog.category);
            } else if (blog.category) {
                setCategory('Custom');
                setCustomCategory(blog.category);
            }

            setLoading(false);
        } catch (err) {
            setStatusError(err.response?.data?.message || 'Failed to fetch blog post details');
            setLoading(false);
        }
    };

    // Auto slug generator
    const handleTitleChange = (e) => {
        const value = e.target.value;
        setTitle(value);
        if (statusError) setStatusError('');
        if (autoSlug && !isEditMode) {
            const slugified = value
                .toLowerCase()
                .trim()
                .replace(/\s+/g, '-')
                .replace(/[^\w\-]+/g, '')
                .replace(/\-\-+/g, '-')
                .replace(/^-+/, '')
                .replace(/-+$/, '');
            setSlug(slugified);
        }
    };

    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        try {
            setUploadingImage(true);
            setStatusError('');
            const uploadedUrl = await uploadImageUniversal(file);
            setCoverImage(uploadedUrl);
            if (!coverImageAlt && title) {
                setCoverImageAlt(title);
            }
            setUploadingImage(false);
        } catch (err) {
            setStatusError('Image upload failed: ' + (err.response?.data?.message || err.message));
            setUploadingImage(false);
        }
    };

    const handleInlineImageFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        try {
            setUploadingInlineImg(true);
            setStatusError('');
            const uploadedUrl = await uploadImageUniversal(file);
            setInlineImgUrl(uploadedUrl);
            if (!inlineImgAlt && title) {
                setInlineImgAlt(title);
            }
            setUploadingInlineImg(false);
        } catch (err) {
            setStatusError('Content image upload failed: ' + (err.response?.data?.message || err.message));
            setUploadingInlineImg(false);
        }
    };

    const insertImageIntoContent = (imgUrl, imgAlt, imgCaption = '') => {
        const cleanUrl = (imgUrl || '').trim();
        if (!cleanUrl) {
            setStatusError('⚠️ Please upload an image or enter an Image URL first.');
            return;
        }
        const cleanAlt = (imgAlt || title || 'Ayurvedic health guide image').trim().replace(/"/g, '&quot;');
        const cleanCaption = (imgCaption || '').trim();
        const figureHtml = cleanCaption
            ? `\n<figure class="ksv-blog-figure">\n  <img src="${cleanUrl}" alt="${cleanAlt}" />\n  <figcaption>${cleanCaption}</figcaption>\n</figure>\n`
            : `\n<figure class="ksv-blog-figure">\n  <img src="${cleanUrl}" alt="${cleanAlt}" />\n</figure>\n`;

        const textarea = document.getElementById('blog-content-textarea');
        if (textarea) {
            const start = textarea.selectionStart ?? content.length;
            const end = textarea.selectionEnd ?? content.length;
            const nextContent = content.substring(0, start) + figureHtml + content.substring(end);
            setContent(nextContent);
        } else {
            setContent((prev) => `${prev}\n${figureHtml}`);
        }

        // Also keep in blogImages array if not already present
        setBlogImages((prev) => {
            if (prev.some((item) => item.url === cleanUrl)) return prev;
            return [...prev, { url: cleanUrl, alt: imgAlt || title || '', caption: cleanCaption }];
        });

        setInlineImgUrl('');
        setInlineImgAlt('');
        setInlineImgCaption('');
    };

    const handleAddGalleryImageFile = async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        try {
            setUploadingGalleryIdx('new');
            setStatusError('');
            const uploadedItems = [];
            for (const file of files) {
                const url = await uploadImageUniversal(file);
                uploadedItems.push({
                    url,
                    alt: title || file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
                    caption: ''
                });
            }
            setBlogImages((prev) => [...prev, ...uploadedItems]);
            setUploadingGalleryIdx(null);
        } catch (err) {
            setStatusError('Gallery image upload failed: ' + (err.response?.data?.message || err.message));
            setUploadingGalleryIdx(null);
        }
    };

    const updateGalleryImageField = (index, field, value) => {
        setBlogImages((prev) =>
            prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
        );
    };

    const removeGalleryImage = (index) => {
        setBlogImages((prev) => prev.filter((_, idx) => idx !== index));
    };

    const addFaqItem = () => {
        setFaqs((prev) => [...prev, { question: '', answer: '' }]);
    };

    const updateFaqItem = (index, field, value) => {
        setFaqs((prev) =>
            prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
        );
    };

    const removeFaqItem = (index) => {
        setFaqs((prev) => {
            const next = prev.filter((_, idx) => idx !== index);
            return next.length > 0 ? next : [{ question: '', answer: '' }];
        });
    };

    // Quick formatting helper inside editor textarea
    const insertFormatting = (tagStart, tagEnd = '') => {
        const textarea = document.getElementById('blog-content-textarea');
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selectedText = content.substring(start, end) || 'Sample text';
        const replacement = `${tagStart}${selectedText}${tagEnd}`;

        const newContent = content.substring(0, start) + replacement + content.substring(end);
        setContent(newContent);

        setTimeout(() => {
            textarea.focus();
            textarea.setSelectionRange(start + tagStart.length, start + tagStart.length + selectedText.length);
        }, 50);
    };

    const submitHandler = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        setStatusError('');
        setStatusSuccess('');

        if (!title.trim()) {
            setStatusError('⚠️ Please enter a Blog Title.');
            const el = document.getElementById('blog-title-input');
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.focus();
            }
            return;
        }

        if (!excerpt.trim()) {
            setStatusError('⚠️ Please enter a Short Excerpt / Summary for the blog.');
            const el = document.getElementById('blog-excerpt-input');
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.focus();
            }
            return;
        }

        if (!content.trim()) {
            setStatusError('⚠️ Please enter Article Body Content in the editor.');
            const el = document.getElementById('blog-content-textarea');
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.focus();
            }
            return;
        }

        const finalCategory = category === 'Custom' ? customCategory.trim() || 'General' : category;

        const blogData = {
            title: title.trim(),
            slug: slug.trim() || title.toLowerCase().trim().replace(/\s+/g, '-'),
            excerpt: excerpt.trim(),
            content: content.trim(),
            coverImage: coverImage.trim() || '/logo.png',
            coverImageAlt: coverImageAlt.trim() || title.trim(),
            images: blogImages.filter((img) => img && img.url && img.url.trim()),
            category: finalCategory,
            author: author.trim() || 'Dr. Karan Singh Vaidh',
            readTime: readTime.trim() || '5 min read',
            tags,
            isPublished: Boolean(isPublished),
            isFeatured: Boolean(isFeatured),
            metaTitle: metaTitle.trim() || title.trim(),
            metaDescription: metaDescription.trim() || excerpt.trim(),
            keywords,
            customSchema: customSchema.trim(),
            faqs: faqs
                .filter((f) => f && f.question && f.question.trim() && f.answer && f.answer.trim())
                .map((f) => ({
                    question: f.question.trim(),
                    answer: f.answer.trim()
                }))
        };

        try {
            setSubmitting(true);
            if (isEditMode) {
                await api.put(`/blogs/${id}`, blogData);
                setStatusSuccess('✅ Article updated successfully! Redirecting...');
            } else {
                await api.post('/blogs', blogData);
                setStatusSuccess('✅ Article published successfully! Redirecting...');
            }
            setSubmitting(false);
            setTimeout(() => {
                navigate('/admin/blogs');
            }, 1200);
        } catch (err) {
            console.error('Failed to save blog:', err);
            setSubmitting(false);
            const serverMsg = err.response?.data?.message;
            if (serverMsg) {
                setStatusError(`⚠️ Server Error: ${serverMsg}`);
            } else if (err.message && err.message.includes('Network Error')) {
                setStatusError('⚠️ Network Error: Cannot reach backend server on port 5000. Please start the backend by running START_BACKEND.bat in the project directory.');
            } else {
                setStatusError(`⚠️ ${err.message || 'Failed to save blog post. Please check backend connection.'}`);
            }
        }
    };

    if (loading) {
        return (
            <div className="min-h-[60vh] flex flex-col items-center justify-center">
                <Loader2 size={40} className="text-ayur-green animate-spin mb-4" />
                <p className="text-gray-400 font-medium">Loading article details...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 pb-28">
            {/* Header Navigation */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <Link
                        to="/admin/blogs"
                        className="p-3 bg-white text-gray-600 rounded-2xl border border-gray-100 shadow-sm hover:text-ayur-green hover:bg-gray-50 transition-all"
                    >
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <h2 className="text-2xl font-serif font-bold text-ayur-green italic">
                            {isEditMode ? 'Edit Ayurvedic Article' : 'Draft New Wellness Article'}
                        </h2>
                        <p className="text-gray-400 text-xs font-medium mt-0.5">
                            {isEditMode ? `Updating /${slug}` : 'Publish authentic Ayurvedic guidance and remedies'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex bg-gray-100 p-1 rounded-2xl border border-gray-200">
                        <button
                            type="button"
                            onClick={() => setActiveTab('edit')}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                                activeTab === 'edit' ? 'bg-white text-ayur-green shadow-sm' : 'text-gray-500 hover:text-gray-900'
                            }`}
                        >
                            <Edit3 size={14} />
                            Editor
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('preview')}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                                activeTab === 'preview' ? 'bg-white text-ayur-green shadow-sm' : 'text-gray-500 hover:text-gray-900'
                            }`}
                        >
                            <Eye size={14} />
                            Live Reader Preview
                        </button>
                    </div>
                </div>
            </div>

            {statusError && (
                <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-sm font-semibold rounded-2xl flex items-center gap-3 shadow-sm animate-in fade-in">
                    <AlertCircle size={20} className="text-red-500 flex-shrink-0" />
                    <span>{statusError}</span>
                </div>
            )}

            {statusSuccess && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold rounded-2xl flex items-center gap-3 shadow-sm animate-in fade-in">
                    <Check size={20} className="text-emerald-600 flex-shrink-0" />
                    <span>{statusSuccess}</span>
                </div>
            )}

            <form onSubmit={submitHandler} className="space-y-8">
                {activeTab === 'edit' ? (
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                        {/* Main Left Column (Content & Core Fields) */}
                        <div className="xl:col-span-8 space-y-8">
                            {/* Card 1: Article Identity */}
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-gray-200/40 border border-gray-100 space-y-6">
                                <div className="flex items-center justify-between pb-4 border-b border-gray-50">
                                    <div className="flex items-center gap-3">
                                        <Sparkles size={20} className="text-ayur-gold" />
                                        <h3 className="text-lg font-serif font-bold text-gray-900 italic">Article Identity</h3>
                                    </div>
                                    {!isEditMode && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setTitle('Comprehensive Ayurvedic Treatment for Chronic Respiratory Wellness');
                                                setSlug('comprehensive-ayurvedic-treatment-for-chronic-respiratory-wellness');
                                                setExcerpt('An expert clinical analysis into traditional rasayana therapies, pulmonary cleansing herbs like Vasaka, and restorative breathing practices.');
                                                setContent('<h2>Understanding Respiratory Imbalance in Ayurveda</h2><p>In traditional Ayurveda, respiratory issues emerge from Kapha and Vata imbalances affecting the Pranavaha Srotas (respiratory pathways). Proper purification with herbal decoctions cleanses the alveoli and improves oxygenation naturally.</p><h3>Key Recommended Formulations</h3><ul><li><strong>Vasaka:</strong> Liquefies stubborn bronchial congestion.</li><li><strong>Kantakari:</strong> Relieves chest constriction and coughing spasms.</li><li><strong>Yashtimadhu:</strong> Soothes mucosal inflammation.</li></ul><p>Consult with Dr. Karan Singh Vaidh for customized dosage based on personal prakriti.</p>');
                                                setStatusError('');
                                            }}
                                            className="text-[11px] font-bold text-ayur-green hover:underline cursor-pointer bg-ayur-green/10 px-3 py-1 rounded-full"
                                        >
                                            + Fill Sample Template
                                        </button>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                        Blog Title *
                                    </label>
                                    <input
                                        id="blog-title-input"
                                        type="text"
                                        placeholder="e.g. Natural Ayurvedic Remedies for Asthma & Bronchial Care"
                                        value={title}
                                        onChange={handleTitleChange}
                                        className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-ayur-green/20 text-base font-semibold text-gray-900 transition-all placeholder:text-gray-300"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between px-1">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                                            URL Permalink (Slug) *
                                        </label>
                                        {!isEditMode && (
                                            <label className="flex items-center gap-2 cursor-pointer text-[10px] font-bold text-ayur-green">
                                                <input
                                                    type="checkbox"
                                                    checked={autoSlug}
                                                    onChange={(e) => setAutoSlug(e.target.checked)}
                                                    className="rounded text-ayur-green focus:ring-ayur-green"
                                                />
                                                Auto-generate from Title
                                            </label>
                                        )}
                                    </div>
                                    <div className="flex items-center bg-gray-50 rounded-2xl px-4 py-3">
                                        <span className="text-xs font-bold text-gray-400 select-none">/blog/</span>
                                        <input
                                            type="text"
                                            placeholder="natural-ayurvedic-remedies-for-asthma"
                                            value={slug}
                                            onChange={(e) => {
                                                setAutoSlug(false);
                                                setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'));
                                            }}
                                            className="w-full bg-transparent border-none focus:ring-0 text-xs font-bold text-ayur-green p-0 ml-1"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                        Short Excerpt / Summary * (For preview cards & SEO snippet)
                                    </label>
                                    <textarea
                                        id="blog-excerpt-input"
                                        rows="3"
                                        placeholder="Brief 2-3 sentence overview highlighting key Ayurvedic concepts discussed in this post..."
                                        value={excerpt}
                                        onChange={(e) => {
                                            setExcerpt(e.target.value);
                                            if (statusError) setStatusError('');
                                        }}
                                        className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-ayur-green/20 text-sm font-medium text-gray-700 transition-all placeholder:text-gray-300"
                                    />
                                </div>
                            </div>

                            {/* Card 2: Main Body Content */}
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-gray-200/40 border border-gray-100 space-y-6">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-50">
                                    <div className="flex items-center gap-3">
                                        <Edit3 size={20} className="text-ayur-green" />
                                        <h3 className="text-lg font-serif font-bold text-gray-900 italic">Article Body Content</h3>
                                    </div>

                                    {/* Formatting Toolbar */}
                                    <div className="flex items-center gap-1.5 flex-wrap bg-gray-50 p-1.5 rounded-xl border border-gray-100">
                                        <button
                                            type="button"
                                            onClick={() => insertFormatting('<h2>', '</h2>')}
                                            className="px-2 py-1 text-xs font-bold text-gray-600 hover:bg-white rounded hover:text-ayur-green transition-colors"
                                            title="Heading 2"
                                        >
                                            H2
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertFormatting('<h3>', '</h3>')}
                                            className="px-2 py-1 text-xs font-bold text-gray-600 hover:bg-white rounded hover:text-ayur-green transition-colors"
                                            title="Heading 3"
                                        >
                                            H3
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertFormatting('<strong>', '</strong>')}
                                            className="px-2 py-1 text-xs font-bold text-gray-600 hover:bg-white rounded hover:text-ayur-green transition-colors"
                                            title="Bold"
                                        >
                                            <Bold size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertFormatting('<ul>\n  <li>', '</li>\n  <li>Point 2</li>\n</ul>')}
                                            className="px-2 py-1 text-xs font-bold text-gray-600 hover:bg-white rounded hover:text-ayur-green transition-colors"
                                            title="Bullet List"
                                        >
                                            <List size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertFormatting('<blockquote>', '</blockquote>')}
                                            className="px-2 py-1 text-xs font-bold text-gray-600 hover:bg-white rounded hover:text-ayur-green transition-colors"
                                            title="Quote"
                                        >
                                            <Quote size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => insertFormatting('<p>', '</p>')}
                                            className="px-2 py-1 text-xs font-bold text-gray-600 hover:bg-white rounded hover:text-ayur-green transition-colors"
                                            title="Paragraph"
                                        >
                                            P
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <textarea
                                        id="blog-content-textarea"
                                        rows="18"
                                        placeholder="Write full HTML or text content here... Use <h2>, <h3>, <p>, <ul>, <li>, <strong> tags for beautiful formatting."
                                        value={content}
                                        onChange={(e) => {
                                            setContent(e.target.value);
                                            if (statusError) setStatusError('');
                                        }}
                                        className="w-full px-6 py-5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-ayur-green/20 font-mono text-sm leading-relaxed text-gray-800 transition-all placeholder:text-gray-300"
                                    />
                                </div>

                                {/* Inline Content Image Uploader with Alt Text */}
                                <div className="p-5 bg-emerald-50/50 border border-ayur-green/20 rounded-2xl space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <ImageIcon size={16} className="text-ayur-green" />
                                            <span className="text-xs font-bold text-ayur-green uppercase tracking-wider">
                                                Upload &amp; Insert Image Inside Blog Content (With Alt Text)
                                            </span>
                                        </div>
                                        <span className="text-[11px] text-gray-500">
                                            Inserts <code>&lt;img src="..." alt="..." /&gt;</code> at cursor position in Article Body
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                        <div className="md:col-span-4 space-y-1">
                                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                                                1. Upload Image or Paste URL
                                            </label>
                                            <div className="flex gap-2">
                                                <label className="px-3 py-2.5 bg-ayur-green text-white hover:bg-ayur-olive rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors flex-shrink-0 shadow-xs">
                                                    <Upload size={13} />
                                                    <span>{uploadingInlineImg ? 'Uploading...' : 'Choose File'}</span>
                                                    <input
                                                        type="file"
                                                        accept="image/*"
                                                        onChange={handleInlineImageFileUpload}
                                                        disabled={uploadingInlineImg}
                                                        className="hidden"
                                                    />
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="Or paste image URL..."
                                                    value={inlineImgUrl}
                                                    onChange={(e) => setInlineImgUrl(e.target.value)}
                                                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800"
                                                />
                                            </div>
                                        </div>

                                        <div className="md:col-span-4 space-y-1">
                                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                                                2. Image Alt Text (SEO) *
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="e.g. Ayurvedic herbs for constipation relief"
                                                value={inlineImgAlt}
                                                onChange={(e) => setInlineImgAlt(e.target.value)}
                                                className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800"
                                            />
                                        </div>

                                        <div className="md:col-span-2 space-y-1">
                                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                                                3. Caption (Optional)
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="Optional caption"
                                                value={inlineImgCaption}
                                                onChange={(e) => setInlineImgCaption(e.target.value)}
                                                className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800"
                                            />
                                        </div>

                                        <div className="md:col-span-2">
                                            <button
                                                type="button"
                                                onClick={() => insertImageIntoContent(inlineImgUrl, inlineImgAlt, inlineImgCaption)}
                                                className="w-full py-2.5 px-3 bg-ayur-green text-white font-bold text-xs rounded-xl hover:bg-ayur-olive transition-colors shadow-sm flex items-center justify-center gap-1.5"
                                            >
                                                <Plus size={14} />
                                                <span>Insert in Blog</span>
                                            </button>
                                        </div>
                                    </div>

                                    {inlineImgUrl && (
                                        <div className="flex items-center gap-3 pt-2">
                                            <img
                                                src={inlineImgUrl}
                                                alt={inlineImgAlt || 'Preview'}
                                                className="w-16 h-12 object-cover rounded-lg border border-gray-200 bg-white"
                                            />
                                            <div className="text-xs text-gray-600 truncate">
                                                Ready to insert: <strong className="text-ayur-green">{inlineImgUrl}</strong>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Card 2B: Multiple Blog Images & Alt Text Manager */}
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-gray-200/40 border border-gray-100 space-y-6">
                                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-50">
                                    <div className="flex items-center gap-3">
                                        <ImageIcon size={20} className="text-ayur-green" />
                                        <div>
                                            <h3 className="text-lg font-serif font-bold text-gray-900 italic">
                                                Blog Images &amp; Alt Text Manager (Multiple Images)
                                            </h3>
                                            <p className="text-xs text-gray-400">
                                                Upload multiple images for this blog, set SEO Alt Text for each image, and insert them anywhere or show in the article.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <label className="px-4 py-2.5 bg-ayur-green text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer hover:bg-ayur-olive transition-colors shadow-sm">
                                            <Upload size={14} />
                                            <span>{uploadingGalleryIdx === 'new' ? 'Uploading Images...' : '+ Upload Multiple Images'}</span>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                multiple
                                                onChange={handleAddGalleryImageFile}
                                                disabled={uploadingGalleryIdx === 'new'}
                                                className="hidden"
                                            />
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setBlogImages((prev) => [...prev, { url: '', alt: title || '', caption: '' }])}
                                            className="px-3.5 py-2.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                                        >
                                            <Plus size={14} />
                                            <span>Add by URL</span>
                                        </button>
                                    </div>
                                </div>

                                {blogImages.length === 0 ? (
                                    <div className="text-center py-8 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                                        <ImageIcon size={32} className="text-gray-300 mx-auto mb-2" />
                                        <p className="text-xs font-semibold text-gray-500">
                                            No additional blog images added yet. Click &ldquo;+ Upload Multiple Images&rdquo; above to add images with custom Alt Text.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {blogImages.map((imgItem, idx) => (
                                            <div
                                                key={idx}
                                                className="p-4 bg-gray-50 rounded-2xl border border-gray-200/80 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                                            >
                                                <div className="w-24 h-20 rounded-xl overflow-hidden bg-white border border-gray-200 flex-shrink-0 flex items-center justify-center">
                                                    {imgItem.url ? (
                                                        <img
                                                            src={imgItem.url}
                                                            alt={imgItem.alt || `Blog Image ${idx + 1}`}
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => (e.target.src = '/logo.png')}
                                                        />
                                                    ) : (
                                                        <ImageIcon size={22} className="text-gray-300" />
                                                    )}
                                                </div>

                                                <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 w-full">
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                                                            Image URL #{idx + 1}
                                                        </label>
                                                        <input
                                                            type="text"
                                                            placeholder="https://ik.imagekit.io/..."
                                                            value={imgItem.url || ''}
                                                            onChange={(e) => updateGalleryImageField(idx, 'url', e.target.value)}
                                                            className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800"
                                                        />
                                                    </div>

                                                    <div className="space-y-1">
                                                        <label className="text-[10px] font-bold text-ayur-green uppercase tracking-wider">
                                                            Alt Text (SEO) *
                                                        </label>
                                                        <input
                                                            type="text"
                                                            placeholder="Describe this image for SEO..."
                                                            value={imgItem.alt || ''}
                                                            onChange={(e) => updateGalleryImageField(idx, 'alt', e.target.value)}
                                                            className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800"
                                                        />
                                                    </div>

                                                    <div className="space-y-1">
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                                                            Caption (Optional)
                                                        </label>
                                                        <input
                                                            type="text"
                                                            placeholder="Optional caption below image"
                                                            value={imgItem.caption || ''}
                                                            onChange={(e) => updateGalleryImageField(idx, 'caption', e.target.value)}
                                                            className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="flex sm:flex-col gap-2 flex-shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => insertImageIntoContent(imgItem.url, imgItem.alt, imgItem.caption)}
                                                        className="px-3 py-1.5 bg-ayur-green/10 text-ayur-green hover:bg-ayur-green hover:text-white rounded-xl text-[11px] font-bold transition-colors"
                                                        title="Insert this image into article body"
                                                    >
                                                        Insert in Text
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeGalleryImage(idx)}
                                                        className="px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1"
                                                        title="Remove image"
                                                    >
                                                        <Trash2 size={12} />
                                                        <span>Remove</span>
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Card 2C: Easy Frequently Asked Questions (FAQs) Builder */}
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-gray-200/40 border border-gray-100 space-y-6">
                                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-50">
                                    <div>
                                        <h3 className="text-lg font-serif font-bold text-gray-900 italic">
                                            Frequently Asked Questions (FAQs)
                                        </h3>
                                        <p className="text-xs text-gray-400 mt-0.5">
                                            Simply enter the Question and Answer below. Click &ldquo;+ Add New FAQ&rdquo; to add more FAQs.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={addFaqItem}
                                        className="px-4 py-2.5 bg-ayur-green text-white rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-ayur-olive transition-colors shadow-sm"
                                    >
                                        <Plus size={14} />
                                        <span>+ Add New FAQ</span>
                                    </button>
                                </div>

                                <div className="space-y-4">
                                    {faqs.map((faq, idx) => (
                                        <div
                                            key={idx}
                                            className="p-5 bg-gray-50 rounded-2xl border border-gray-200/80 space-y-3"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-ayur-green uppercase tracking-wider">
                                                    FAQ #{idx + 1}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => removeFaqItem(idx)}
                                                    className="px-2.5 py-1 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1"
                                                >
                                                    <Trash2 size={12} />
                                                    <span>Remove</span>
                                                </button>
                                            </div>

                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block px-1">
                                                    Question
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g. Is Ayurveda only about taking herbs?"
                                                    value={faq.question}
                                                    onChange={(e) => updateFaqItem(idx, 'question', e.target.value)}
                                                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-ayur-green/20 transition-all"
                                                />
                                            </div>

                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block px-1">
                                                    Answer
                                                </label>
                                                <textarea
                                                    rows="3"
                                                    placeholder="e.g. No. Herbs are only one part. Ayurveda gives equal importance to diet, daily routine, seasonal habits, sleep, exercise and a calm mind."
                                                    value={faq.answer}
                                                    onChange={(e) => updateFaqItem(idx, 'answer', e.target.value)}
                                                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 focus:ring-2 focus:ring-ayur-green/20 transition-all"
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="pt-1">
                                    <button
                                        type="button"
                                        onClick={addFaqItem}
                                        className="w-full py-3 bg-emerald-50/70 hover:bg-emerald-100/70 text-ayur-green border border-dashed border-ayur-green/40 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                                    >
                                        <Plus size={15} />
                                        <span>+ Add Another FAQ Question &amp; Answer</span>
                                    </button>
                                </div>
                            </div>

                            {/* Card 3: SEO Meta Configuration */}
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-gray-200/40 border border-gray-100 space-y-6">
                                <div className="flex items-center gap-3 pb-4 border-b border-gray-50">
                                    <Globe size={20} className="text-ayur-green" />
                                    <h3 className="text-lg font-serif font-bold text-gray-900 italic">SEO Meta & Search Keywords</h3>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                            Meta Title
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Defaults to Blog Title"
                                            value={metaTitle}
                                            onChange={(e) => setMetaTitle(e.target.value)}
                                            className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-ayur-green/20 text-xs font-medium transition-all"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                            Keywords (Comma separated)
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Asthma Remedies, Vasaka, Karan Singh Vaidh"
                                            value={keywords}
                                            onChange={(e) => setKeywords(e.target.value)}
                                            className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-ayur-green/20 text-xs font-medium transition-all"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                        Meta Description
                                    </label>
                                    <textarea
                                        rows="2"
                                        placeholder="Defaults to Short Excerpt"
                                        value={metaDescription}
                                        onChange={(e) => setMetaDescription(e.target.value)}
                                        className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-ayur-green/20 text-xs font-medium transition-all"
                                    />
                                </div>

                                <div className="space-y-2 pt-3 border-t border-gray-100">
                                    <div className="flex items-center justify-between px-1">
                                        <label className="text-[10px] font-bold text-ayur-green uppercase tracking-widest">
                                            Custom Blog Schema / Header Code (&lt;head&gt;)
                                        </label>
                                        <span className="text-[10px] text-gray-400 font-medium">
                                            Auto-injected into page &lt;head&gt;
                                        </span>
                                    </div>
                                    <textarea
                                        rows="8"
                                        placeholder={'Paste custom JSON-LD Schema or <script type="application/ld+json">...</script> here.\nExample:\n<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "BlogPosting",\n  "headline": "..."\n}\n</script>'}
                                        value={customSchema}
                                        onChange={(e) => setCustomSchema(e.target.value)}
                                        className="w-full px-5 py-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-ayur-green/20 font-mono text-xs leading-relaxed text-gray-800 transition-all placeholder:text-gray-300"
                                    />
                                    <p className="text-[11px] text-gray-400 px-1">
                                        Jo bhi Schema ya Header code aap yahan likhoge, wo is blog page ke <code>&lt;head&gt;</code> section me automatically lag jayega.
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Right Sidebar Column (Publishing Options, Category, Cover Image) */}
                        <div className="xl:col-span-4 space-y-8">
                            {/* Sidebar Card 1: Publish Controls */}
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-gray-200/40 border border-gray-100 space-y-6">
                                <h3 className="text-base font-serif font-bold text-gray-900 italic border-b border-gray-50 pb-4">
                                    Publishing Status
                                </h3>

                                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                                    <div>
                                        <span className="text-xs font-bold text-gray-800 block">Published Status</span>
                                        <span className="text-[10px] text-gray-400 font-medium">Visible to website visitors</span>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={isPublished}
                                            onChange={(e) => setIsPublished(e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                                    </label>
                                </div>

                                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                                    <div>
                                        <span className="text-xs font-bold text-gray-800 block">Featured Article</span>
                                        <span className="text-[10px] text-gray-400 font-medium">Highlight in hero section</span>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={isFeatured}
                                            onChange={(e) => setIsFeatured(e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-ayur-gold"></div>
                                    </label>
                                </div>
                            </div>

                            {/* Sidebar Card 2: Cover Image */}
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-gray-200/40 border border-gray-100 space-y-6">
                                <div className="flex items-center gap-3 border-b border-gray-50 pb-4">
                                    <ImageIcon size={18} className="text-ayur-green" />
                                    <h3 className="text-base font-serif font-bold text-gray-900 italic">Cover Image</h3>
                                </div>

                                {coverImage && (
                                    <div className="relative rounded-2xl overflow-hidden border border-gray-100 shadow-sm group aspect-video bg-gray-50">
                                        <img
                                            src={coverImage}
                                            alt="Cover Preview"
                                            className="w-full h-full object-cover"
                                            onError={(e) => (e.target.src = '/logo.png')}
                                        />
                                    </div>
                                )}

                                <div className="space-y-3">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                        Image URL / Path
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. https://ik.imagekit.io/..."
                                        value={coverImage}
                                        onChange={(e) => setCoverImage(e.target.value)}
                                        className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl text-xs font-medium text-gray-800 transition-all"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-ayur-green uppercase tracking-widest px-1">
                                        Featured / Cover Image Alt Text (SEO) *
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. How to choose Ayurvedic medicine for constipation guide"
                                        value={coverImageAlt}
                                        onChange={(e) => setCoverImageAlt(e.target.value)}
                                        className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl text-xs font-medium text-gray-800 focus:ring-2 focus:ring-ayur-green/20 transition-all"
                                    />
                                </div>

                                <div className="space-y-2 pt-2 border-t border-gray-50">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1 block">
                                        Upload New Image
                                    </label>
                                    <ImageKitUpload
                                        label="Upload via ImageKit"
                                        folder="/ksv-blogs"
                                        onUploadSuccess={(url) => setCoverImage(url)}
                                    />

                                    <div className="relative pt-2">
                                        <label className="w-full py-2.5 bg-gray-50 hover:bg-gray-100 text-gray-600 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors border border-gray-100">
                                            <Upload size={14} />
                                            <span>{uploadingImage ? 'Uploading File...' : 'Upload Local File'}</span>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                onChange={handleFileUpload}
                                                disabled={uploadingImage}
                                                className="hidden"
                                            />
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {/* Sidebar Card 3: Categorization & Metadata */}
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-gray-200/40 border border-gray-100 space-y-6">
                                <h3 className="text-base font-serif font-bold text-gray-900 italic border-b border-gray-50 pb-4">
                                    Category & Author Details
                                </h3>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                        Therapeutic Category
                                    </label>
                                    <select
                                        value={category}
                                        onChange={(e) => setCategory(e.target.value)}
                                        className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl text-xs font-bold text-ayur-green focus:ring-2 focus:ring-ayur-green/20"
                                    >
                                        {categoriesList.map((cat) => (
                                            <option key={cat} value={cat}>
                                                {cat}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {category === 'Custom' && (
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                            Custom Category Name
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Enter custom category"
                                            value={customCategory}
                                            onChange={(e) => setCustomCategory(e.target.value)}
                                            className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl text-xs font-medium"
                                        />
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                        Author Name
                                    </label>
                                    <div className="flex items-center bg-gray-50 rounded-2xl px-4 py-2.5">
                                        <User size={16} className="text-gray-400 mr-2" />
                                        <input
                                            type="text"
                                            value={author}
                                            onChange={(e) => setAuthor(e.target.value)}
                                            className="w-full bg-transparent border-none focus:ring-0 text-xs font-bold text-gray-800 p-0"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                        Estimated Read Time
                                    </label>
                                    <div className="flex items-center bg-gray-50 rounded-2xl px-4 py-2.5">
                                        <Clock size={16} className="text-gray-400 mr-2" />
                                        <input
                                            type="text"
                                            value={readTime}
                                            onChange={(e) => setReadTime(e.target.value)}
                                            className="w-full bg-transparent border-none focus:ring-0 text-xs font-bold text-gray-800 p-0"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-1">
                                        Tags (Comma separated)
                                    </label>
                                    <div className="flex items-center bg-gray-50 rounded-2xl px-4 py-2.5">
                                        <Tag size={16} className="text-gray-400 mr-2" />
                                        <input
                                            type="text"
                                            placeholder="Asthma, Remedies, Health"
                                            value={tags}
                                            onChange={(e) => setTags(e.target.value)}
                                            className="w-full bg-transparent border-none focus:ring-0 text-xs font-medium text-gray-800 p-0"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    /* Live Reader Preview Tab — Exact 1:1 Match with Public BlogDetailPage */
                    (() => {
                        const { html: previewHtml, toc: previewToc, disclaimer: previewDisclaimer } =
                            transformPreviewBlogContent(content, faqs);
                        const previewSubtitle =
                            excerpt && excerpt.trim().split(/\s+/).length > 4
                                ? excerpt
                                : metaDescription || excerpt || '';
                        const previewCategory = category === 'Custom' ? customCategory || 'General' : category;

                        return (
                            <div className="bg-[#FDFBF7] rounded-[2.5rem] border border-gray-200/80 p-6 sm:p-10 shadow-inner">
                                <style>{`
                                    .ksv-article-prose h2 {
                                        font-family: Georgia, Cambria, "Times New Roman", Times, serif;
                                        font-size: 1.75rem;
                                        line-height: 1.3;
                                        color: #1E4D2B;
                                        margin: 2.5rem 0 0.9rem;
                                        font-weight: 700;
                                        scroll-margin-top: 100px;
                                    }
                                    .ksv-article-prose h3 {
                                        font-family: Georgia, Cambria, "Times New Roman", Times, serif;
                                        font-size: 1.35rem;
                                        line-height: 1.35;
                                        color: #1E4D2B;
                                        margin: 1.8rem 0 0.6rem;
                                        font-weight: 700;
                                    }
                                    .ksv-article-prose p {
                                        font-size: 1.0625rem;
                                        line-height: 1.8;
                                        margin: 0 0 1.15rem;
                                        color: #374151;
                                    }
                                    .ksv-article-prose ul, .ksv-article-prose ol {
                                        font-size: 1.0625rem;
                                        line-height: 1.75;
                                        margin: 0 0 1.35rem;
                                        padding-left: 1.5rem;
                                        color: #374151;
                                    }
                                    .ksv-article-prose ul { list-style-type: disc; }
                                    .ksv-article-prose ol { list-style-type: decimal; }
                                    .ksv-article-prose li { margin-bottom: 0.5rem; }
                                    .ksv-article-prose strong { color: #111827; font-weight: 700; }
                                    .ksv-article-prose a { color: #1E4D2B; text-decoration: underline; font-weight: 600; }
                                    .ksv-article-prose img {
                                        max-width: 100%;
                                        height: auto;
                                        border-radius: 1rem;
                                        margin: 1.5rem 0;
                                        display: block;
                                    }
                                    .ksv-article-prose .tbl {
                                        width: 100%;
                                        border-collapse: collapse;
                                        font-size: 0.95rem;
                                        line-height: 1.5;
                                        margin: 1.5rem 0 2rem;
                                        border-radius: 0.75rem;
                                        overflow: hidden;
                                        border: 1px solid #E5E7EB;
                                    }
                                    .ksv-article-prose .tbl th {
                                        background: #1E4D2B;
                                        color: #FFFFFF;
                                        text-align: left;
                                        padding: 12px 16px;
                                        font-weight: 600;
                                    }
                                    .ksv-article-prose .tbl td {
                                        padding: 12px 16px;
                                        border-bottom: 1px solid #E5E7EB;
                                        vertical-align: top;
                                        background: #FFFFFF;
                                    }
                                    .ksv-article-prose .tbl tr:nth-child(even) td {
                                        background: #F9FAFB;
                                    }
                                    .ksv-faq-item {
                                        background: #FFFFFF;
                                        border: 1px solid #E5E7EB;
                                        border-radius: 1rem;
                                        padding: 1rem 1.25rem;
                                        margin-bottom: 0.75rem;
                                    }
                                    .ksv-faq-summary {
                                        display: flex;
                                        align-items: center;
                                        justify-content: space-between;
                                        gap: 1rem;
                                        font-weight: 700;
                                        font-size: 1.05rem;
                                        color: #111827;
                                        cursor: pointer;
                                        list-style: none;
                                    }
                                    .ksv-faq-summary::-webkit-details-marker { display: none; }
                                    details[open] .chev { transform: rotate(180deg); }
                                    .ksv-faq-body {
                                        margin-top: 0.75rem;
                                        padding-top: 0.75rem;
                                        border-top: 1px solid #F3F4F6;
                                        font-size: 1rem;
                                        line-height: 1.7;
                                        color: #4B5563;
                                    }
                                    .ksv-faq-body p { margin: 0 !important; }
                                    .ksv-toc-link {
                                        display: block;
                                        padding: 8px 12px;
                                        border-radius: 10px;
                                        text-decoration: none !important;
                                        color: #4B5563;
                                        font-size: 14px;
                                        line-height: 1.45;
                                        transition: background 0.15s, color 0.15s;
                                        margin-bottom: 4px;
                                    }
                                    .ksv-toc-link:hover {
                                        background: #F3F4F6;
                                        color: #1E4D2B;
                                    }
                                    .ksv-toc-link.active {
                                        background: #E3EED5;
                                        color: #1E4D2B;
                                        font-weight: 700;
                                    }
                                `}</style>

                                <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-start gap-8 lg:gap-12">
                                    {/* Left Column: Main Article */}
                                    <article className="flex-1 min-w-0 space-y-8">
                                        <header className="space-y-5">
                                            <div className="flex flex-wrap items-center gap-3">
                                                <span className="px-4 py-1.5 bg-ayur-green/10 text-ayur-green text-xs font-bold rounded-full uppercase tracking-wider">
                                                    {previewCategory}
                                                </span>
                                                {isFeatured && (
                                                    <span className="px-4 py-1.5 bg-ayur-gold text-white text-xs font-bold rounded-full uppercase tracking-wider shadow-sm">
                                                        Featured Insights
                                                    </span>
                                                )}
                                            </div>

                                            <h1 className="text-3xl sm:text-4xl md:text-5xl font-serif font-bold text-gray-900 leading-tight">
                                                {title || 'Untitled Article Header'}
                                            </h1>

                                            <div className="flex flex-wrap items-center justify-between gap-4 py-4 border-y border-gray-200/80 text-xs text-gray-600 font-medium">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-full bg-ayur-green text-white font-bold flex items-center justify-center shadow-md">
                                                        KS
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-gray-900">{author || 'Karan Singh Vaidh'}</span>
                                                        <span className="text-[11px] text-gray-400">Ayurveda Acharya · Ayurvedic Practitioner, Solan</span>
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-4 text-gray-500">
                                                    <span>
                                                        {new Date().toLocaleDateString('en-US', {
                                                            month: 'long',
                                                            day: 'numeric',
                                                            year: 'numeric'
                                                        })}
                                                    </span>
                                                    <span>•</span>
                                                    <span>{readTime || '5 min read'}</span>
                                                </div>
                                            </div>
                                        </header>

                                        {coverImage && coverImage !== '/logo.png' && (
                                            <div className="rounded-3xl overflow-hidden shadow-xl aspect-video bg-gray-100 border border-gray-100 max-h-[440px]">
                                                <img
                                                    src={coverImage.startsWith('/uploads/') ? `${REMOTE_SERVER_ORIGIN}${coverImage}` : coverImage}
                                                    alt={coverImageAlt || title || 'Cover'}
                                                    className="w-full h-full object-cover"
                                                    onError={(e) => (e.target.src = '/logo.png')}
                                                />
                                            </div>
                                        )}

                                        {previewSubtitle && (
                                            <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
                                                {previewSubtitle}
                                            </p>
                                        )}

                                        <div
                                            className="ksv-article-prose bg-white p-6 sm:p-10 rounded-3xl border border-gray-100 shadow-sm"
                                            dangerouslySetInnerHTML={{
                                                __html: previewHtml || '<p>Article body preview will render here...</p>'
                                            }}
                                        />

                                        {Array.isArray(blogImages) &&
                                            blogImages.filter((img) => img && img.url && !(content || '').includes(img.url)).length > 0 && (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                                    {blogImages
                                                        .filter((img) => img && img.url && !(content || '').includes(img.url))
                                                        .map((img, idx) => (
                                                            <figure
                                                                key={idx}
                                                                className="bg-white p-3 rounded-3xl border border-gray-100 shadow-sm overflow-hidden"
                                                            >
                                                                <img
                                                                    src={img.url.startsWith('/uploads/') ? `${REMOTE_SERVER_ORIGIN}${img.url}` : img.url}
                                                                    alt={img.alt || title}
                                                                    className="w-full h-64 object-cover rounded-2xl"
                                                                />
                                                                {img.caption && (
                                                                    <figcaption className="text-xs text-gray-500 text-center mt-2 italic">
                                                                        {img.caption}
                                                                    </figcaption>
                                                                )}
                                                            </figure>
                                                        ))}
                                                </div>
                                            )}

                                        <div className="bg-white border border-gray-200 rounded-2xl p-5 text-xs sm:text-sm text-gray-600 leading-relaxed">
                                            <strong className="text-gray-900">Medical Disclaimer: </strong>
                                            {previewDisclaimer ||
                                                'This article gives general Ayurvedic educational information only. It does not replace personalised medical advice, diagnosis, or treatment. Consult a qualified healthcare professional before starting any herbal product.'}
                                        </div>

                                        <div className="bg-gradient-to-r from-ayur-green via-[#143d25] to-ayur-green p-8 sm:p-10 rounded-[2.5rem] text-white shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-6">
                                            <div className="space-y-2 text-center sm:text-left">
                                                <h3 className="text-2xl font-serif font-bold italic !text-white" style={{ color: '#FFFFFF' }}>
                                                    Need Personalized Health Guidance?
                                                </h3>
                                                <p className="text-xs sm:text-sm text-gray-200 font-light">
                                                    Book a direct video/telephonic consultation with Dr. Karan Singh Vaidh.
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap justify-center gap-3 flex-shrink-0">
                                                <span className="px-6 py-3.5 bg-ayur-gold text-ayur-green font-bold text-xs rounded-xl shadow-md">
                                                    Book Appointment
                                                </span>
                                                <span className="px-6 py-3.5 bg-white/10 text-white font-bold text-xs rounded-xl border border-white/20">
                                                    Shop Medicine
                                                </span>
                                            </div>
                                        </div>
                                    </article>

                                    {/* Right Column: "ON THIS PAGE" Table of Contents Preview */}
                                    {previewToc.length > 0 && (
                                        <aside className="w-full lg:w-[300px] flex-shrink-0 lg:sticky lg:top-24">
                                            <div className="bg-white border border-gray-200/90 rounded-2xl p-5 shadow-sm">
                                                <div className="text-xs font-bold uppercase tracking-wider text-gray-500 px-3 pb-3 mb-3 border-b border-gray-200">
                                                    ON THIS PAGE
                                                </div>
                                                <nav aria-label="Table of Contents Preview">
                                                    {previewToc.map((item, idx) => (
                                                        <a
                                                            key={item.id}
                                                            href={`#${item.id}`}
                                                            className={`ksv-toc-link ${idx === 0 ? 'active' : ''}`}
                                                        >
                                                            {item.title}
                                                        </a>
                                                    ))}
                                                </nav>
                                            </div>
                                        </aside>
                                    )}
                                </div>
                            </div>
                        );
                    })()
                )}

                {/* Sticky Action Footer */}
                <div className="fixed bottom-6 right-6 left-6 md:left-80 z-40 bg-white/95 backdrop-blur-md p-4 rounded-3xl border border-gray-200/80 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                        <Link
                            to="/admin/blogs"
                            className="px-6 py-3 text-gray-500 font-bold text-xs rounded-xl hover:bg-gray-100 transition-colors"
                        >
                            Cancel
                        </Link>
                        {statusError && (
                            <span className="text-xs font-bold text-red-600 truncate max-w-xs md:max-w-md">
                                {statusError}
                            </span>
                        )}
                        {statusSuccess && (
                            <span className="text-xs font-bold text-emerald-600 truncate max-w-xs md:max-w-md">
                                {statusSuccess}
                            </span>
                        )}
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className="px-8 py-3.5 bg-ayur-green text-white font-bold text-sm rounded-2xl shadow-xl shadow-ayur-green/20 hover:bg-ayur-olive transition-all flex items-center justify-center gap-2 disabled:opacity-50 w-full sm:w-auto"
                    >
                        {submitting ? (
                            <Loader2 size={18} className="animate-spin" />
                        ) : (
                            <Save size={18} />
                        )}
                        <span>{isEditMode ? 'Update Article' : 'Publish Article'}</span>
                    </button>
                </div>
            </form>
        </div>
    );
};

export default BlogForm;
