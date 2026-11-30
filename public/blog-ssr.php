<?php
/**
 * Dynamic SSR / Pre-render Fallback for Newly Added Blogs on Hostinger (Apache + PHP)
 * Ensures View Page Source (Ctrl + U) on any newly created /blog/<slug> shows the exact
 * blog title, meta description, canonical URL, custom schema, and full blog HTML body
 * even before a new static build is uploaded.
 */
header('Content-Type: text/html; charset=utf-8');

$slug = isset($_GET['slug']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', $_GET['slug']) : '';
$staticBlogFile = __DIR__ . '/blog/' . $slug . '/index.html';

// If a static pre-rendered HTML file already exists for this blog slug, serve it directly
if ($slug && file_exists($staticBlogFile)) {
    readfile($staticBlogFile);
    exit;
}

$baseIndexFile = __DIR__ . '/index.html';
if (!file_exists($baseIndexFile)) {
    http_response_code(404);
    echo 'index.html not found';
    exit;
}

$html = file_get_contents($baseIndexFile);
if (!$slug) {
    echo $html;
    exit;
}

// Fetch live blog post from active Render backend API
$apiUrl = 'https://server-pevq.onrender.com/api/blogs/' . urlencode($slug);
$ctx = stream_context_create([
    'http' => [
        'method' => 'GET',
        'timeout' => 8,
        'header' => "Accept: application/json\r\n"
    ]
]);

$response = @file_get_contents($apiUrl, false, $ctx);
$blog = null;
if ($response) {
    $decoded = json_decode($response, true);
    if (isset($decoded['blog']) && is_array($decoded['blog'])) {
        $blog = $decoded['blog'];
    }
}

if (!$blog) {
    echo $html;
    exit;
}

$siteUrl = 'https://thekaransinghvaidh.com';
$title = (!empty($blog['metaTitle']) ? $blog['metaTitle'] : $blog['title']) . ' | Dr. Karan Singh Vaidh';
$desc = !empty($blog['metaDescription']) ? $blog['metaDescription'] : (!empty($blog['excerpt']) ? $blog['excerpt'] : $blog['title']);
$canonical = $siteUrl . '/blog/' . $blog['slug'];
$ogImage = !empty($blog['coverImage']) ? $blog['coverImage'] : ($siteUrl . '/logo.png');
$coverAlt = !empty($blog['coverImageAlt']) ? $blog['coverImageAlt'] : $blog['title'];
$author = !empty($blog['author']) ? $blog['author'] : 'Karan Singh Vaidh';
$category = !empty($blog['category']) ? $blog['category'] : 'Ayurveda Care';
$readTime = !empty($blog['readTime']) ? $blog['readTime'] : '5 min read';
$content = !empty($blog['content']) ? $blog['content'] : '<p>' . htmlspecialchars($desc, ENT_QUOTES, 'UTF-8') . '</p>';

$customSchemaHtml = '';
if (!empty($blog['customSchema'])) {
    $trimmedSchema = trim($blog['customSchema']);
    if (strpos($trimmedSchema, '<') === 0) {
        $customSchemaHtml = "\n  " . $trimmedSchema;
    } else {
        $customSchemaHtml = "\n  <script type=\"application/ld+json\">" . $trimmedSchema . "</script>";
    }
}

$escTitle = htmlspecialchars($title, ENT_QUOTES, 'UTF-8');
$escDesc = htmlspecialchars($desc, ENT_QUOTES, 'UTF-8');
$escCanonical = htmlspecialchars($canonical, ENT_QUOTES, 'UTF-8');
$escOgImage = htmlspecialchars($ogImage, ENT_QUOTES, 'UTF-8');
$escHeadline = htmlspecialchars($blog['title'], ENT_QUOTES, 'UTF-8');
$escCoverAlt = htmlspecialchars($coverAlt, ENT_QUOTES, 'UTF-8');
$escAuthor = htmlspecialchars($author, ENT_QUOTES, 'UTF-8');
$escCategory = htmlspecialchars($category, ENT_QUOTES, 'UTF-8');
$escReadTime = htmlspecialchars($readTime, ENT_QUOTES, 'UTF-8');

$blogPostingSchema = json_encode([
    '@context' => 'https://schema.org',
    '@type' => 'BlogPosting',
    '@id' => $canonical . '#article',
    'headline' => $blog['title'],
    'description' => $desc,
    'image' => $ogImage,
    'author' => [
        '@type' => 'Person',
        'name' => $author
    ],
    'publisher' => [
        '@type' => 'Organization',
        'name' => 'Karan Singh Vaidh',
        'url' => $siteUrl
    ],
    'mainEntityOfPage' => $canonical
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

$seoHeadBlock = <<<HTML
  <!-- SSG Pre-rendered SEO Meta & Structured Data -->
  <title>{$escTitle}</title>
  <meta name="description" content="{$escDesc}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="{$escCanonical}" />

  <!-- Open Graph / Facebook -->
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="The Karan Singh Vaidh" />
  <meta property="og:url" content="{$escCanonical}" />
  <meta property="og:title" content="{$escTitle}" />
  <meta property="og:description" content="{$escDesc}" />
  <meta property="og:image" content="{$escOgImage}" />

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:url" content="{$escCanonical}" />
  <meta name="twitter:title" content="{$escTitle}" />
  <meta name="twitter:description" content="{$escDesc}" />
  <meta name="twitter:image" content="{$escOgImage}" />

  <!-- JSON-LD Structured Data -->
  <script type="application/ld+json">{$blogPostingSchema}</script>{$customSchemaHtml}
  <!-- /SSG Pre-rendered SEO Meta -->
HTML;

$blogBodyHtml = <<<HTML
<div id="root"><!-- SSG_BODY -->
  <main class="min-h-screen bg-[#FDFBF7] font-sans pt-6 pb-20">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-start gap-8 lg:gap-12">
      <article itemscope itemtype="https://schema.org/BlogPosting" class="flex-1 min-w-0 space-y-8">
        <header class="space-y-5">
          <span class="px-4 py-1.5 bg-ayur-green/10 text-ayur-green text-xs font-bold rounded-full uppercase tracking-wider">{$escCategory}</span>
          <h1 itemprop="headline" class="text-3xl sm:text-4xl md:text-5xl font-serif font-bold text-gray-900 leading-tight">{$escHeadline}</h1>
          <p class="text-base sm:text-lg text-gray-600 leading-relaxed">{$escDesc}</p>
          <div class="text-xs text-gray-600 font-medium">By <strong itemprop="author">{$escAuthor}</strong> • {$escReadTime}</div>
        </header>
        <div class="rounded-3xl overflow-hidden shadow-xl aspect-video bg-gray-100 border border-gray-100 max-h-[440px]">
          <img itemprop="image" src="{$escOgImage}" alt="{$escCoverAlt}" class="w-full h-full object-cover" />
        </div>
        <div itemprop="articleBody" class="ksv-article-prose bg-white p-6 sm:p-10 rounded-3xl border border-gray-100 shadow-sm">
          {$content}
        </div>
      </article>
    </div>
  </main>
<!-- /SSG_BODY --></div>
HTML;

// Replace Homepage SSG Head & Body with this Blog's exact Head & Body
$html = preg_replace('/<!-- SSG Pre-rendered SEO Meta[\s\S]*?<!-- \/SSG Pre-rendered SEO Meta -->/i', $seoHeadBlock, $html);
$html = preg_replace('/<div id="root">[\s\S]*?<!-- \/SSG_BODY --><\/div>/i', $blogBodyHtml, $html);

echo $html;
