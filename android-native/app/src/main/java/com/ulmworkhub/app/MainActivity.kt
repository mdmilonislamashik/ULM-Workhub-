package com.ulmworkhub.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.unit.dp

private const val START_URL = "https://ulm-workhub.vercel.app/welcome.html"
private const val TAG = "ULMWorkHubWeb"
private const val WORKHUB_HOST = "ulm-workhub.vercel.app"
private const val SUPABASE_AUTH_HOST = "vmxmkrwkwgbsvjpckeix.supabase.co"
private const val SSL_COMMERZ_HOST = "securepay.sslcommerz.com"
private const val SSL_COMMERZ_SANDBOX_HOST = "sandbox.sslcommerz.com"

class MainActivity : ComponentActivity() {
    private var activeWebView: WebView? = null
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingAuthCallback: Uri? = null

    private inner class NativeAuthBridge {
        @JavascriptInterface
        fun openExternal(url: String) {
            val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return
            if (uri.scheme != "https" || uri.host != SUPABASE_AUTH_HOST) return
            runOnUiThread {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                } catch (error: Exception) {
                    Log.e(TAG, "Could not open Google sign-in in browser", error)
                }
            }
        }
    }

    private fun handleAuthIntent(uri: Uri?) {
        if (uri?.scheme != "ulmworkhub" || uri.host != "auth-callback") return
        val code = uri.getQueryParameter("code")
        val authError = uri.getQueryParameter("error")
        if (code.isNullOrBlank() && authError.isNullOrBlank()) {
            Log.e(TAG, "OAuth callback contained neither a code nor an error")
            return
        }
        val builder = Uri.Builder().scheme("https").authority(WORKHUB_HOST).appendPath("auth-callback")
            .appendQueryParameter("redirect", uri.getQueryParameter("redirect") ?: "/index.html")
        if (!code.isNullOrBlank()) builder.appendQueryParameter("code", code)
        if (!authError.isNullOrBlank()) builder.appendQueryParameter("error", authError)
        uri.getQueryParameter("error_description")?.let { builder.appendQueryParameter("error_description", it) }
        val callback = builder.build()
        val view = activeWebView
        if (view != null) view.post { view.loadUrl(callback.toString()) }
        else pendingAuthCallback = callback
    }

    private val filePicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        pendingFileCallback?.onReceiveValue(if (uri == null) null else arrayOf(uri))
        pendingFileCallback = null
    }

    fun requestFileUpload(callback: ValueCallback<Array<Uri>>): Boolean {
        pendingFileCallback?.onReceiveValue(null)
        pendingFileCallback = callback
        return try {
            filePicker.launch(arrayOf("*/*"))
            true
        } catch (error: Exception) {
            Log.e(TAG, "Could not open file picker", error)
            pendingFileCallback = null
            false
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(5, 13, 28)
        window.navigationBarColor = android.graphics.Color.rgb(5, 13, 28)
        setContent { WorkhubWebApp(this) }
        intent?.data?.let { handleAuthIntent(it) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleAuthIntent(intent.data)
    }

    override fun onPause() {
        activeWebView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        activeWebView?.onResume()
    }

    override fun onDestroy() {
        pendingFileCallback?.onReceiveValue(null)
        pendingFileCallback = null
        activeWebView?.apply {
            stopLoading()
            loadUrl("about:blank")
            removeAllViews()
            destroy()
        }
        activeWebView = null
        super.onDestroy()
    }

    fun installNativeAuthBridge(view: WebView) {
        view.addJavascriptInterface(NativeAuthBridge(), "ULMNativeAuth")
    }

    fun attachWebView(view: WebView) {
        activeWebView = view
        pendingAuthCallback?.let { callback ->
            pendingAuthCallback = null
            view.post { view.loadUrl(callback.toString()) }
        }
    }

    fun goBackInWebView(): Boolean {
        val view = activeWebView ?: return false
        return if (view.canGoBack()) {
            view.goBack()
            true
        } else false
    }

    fun openInsideApp(url: String) {
        val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return
        val allowed = uri.scheme == "https" && uri.host in setOf(WORKHUB_HOST, SSL_COMMERZ_HOST, SSL_COMMERZ_SANDBOX_HOST)
        if (allowed) activeWebView?.loadUrl(uri.toString())
        else if (uri.scheme == "https" || uri.scheme == "http") runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
    }

    fun reloadPage() { activeWebView?.reload() }
}

@Composable
private fun WorkhubWebApp(activity: MainActivity) {
    var progress by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var pageError by remember { mutableStateOf(false) }

    BackHandler {
        if (!activity.goBackInWebView()) activity.finish()
    }

    MaterialTheme {
        Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFF050D1C)) {
            // Android 15 enforces edge-to-edge for targetSdk 35. Apply the status-bar
            // inset so the website's fixed header is not drawn underneath system icons.
            Box(
                Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(WindowInsets.statusBars)
            ) {
                AndroidView(
                    modifier = Modifier.fillMaxSize(),
                    factory = { context ->
                        WebView(context).apply {
                            isFocusable = true
                            isFocusableInTouchMode = true
                            settings.userAgentString = "${settings.userAgentString} ULMWorkHubAndroid"
                            activity.installNativeAuthBridge(this)
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            settings.databaseEnabled = true
                            settings.loadsImagesAutomatically = true
                            settings.javaScriptCanOpenWindowsAutomatically = true
                            settings.setSupportMultipleWindows(true)
                            settings.mediaPlaybackRequiresUserGesture = false
                            settings.allowFileAccess = false
                            settings.allowContentAccess = true
                            settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                            CookieManager.getInstance().setAcceptCookie(true)
                            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

                            webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                                    val uri = request.url
                                    val scheme = uri.scheme?.lowercase()
                                    if (scheme == "https" && uri.host in setOf(WORKHUB_HOST, SSL_COMMERZ_HOST, SSL_COMMERZ_SANDBOX_HOST)) return false
                                    if (scheme == "about" && uri.toString() == "about:blank") return false
                                    if (scheme == "ulmworkhub" || scheme == "mailto" || scheme == "tel") {
                                        return try { context.startActivity(Intent(Intent.ACTION_VIEW, uri)); true } catch (_: Exception) { true }
                                    }
                                    if (scheme == "http" || scheme == "https") {
                                        return try { context.startActivity(Intent(Intent.ACTION_VIEW, uri)); true }
                                        catch (_: ActivityNotFoundException) { true } catch (_: Exception) { true }
                                    }
                                    return true
                                }

                                @Suppress("DEPRECATION")
                                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                                    val uri = Uri.parse(url)
                                    val scheme = uri.scheme?.lowercase()
                                    if (scheme == "https" && uri.host in setOf(WORKHUB_HOST, SSL_COMMERZ_HOST, SSL_COMMERZ_SANDBOX_HOST)) return false
                                    if (scheme == "about" && uri.toString() == "about:blank") return false
                                    if (scheme == "ulmworkhub" || scheme == "mailto" || scheme == "tel") return try { context.startActivity(Intent(Intent.ACTION_VIEW, uri)); true } catch (_: Exception) { true }
                                    if (scheme == "http" || scheme == "https") return try { context.startActivity(Intent(Intent.ACTION_VIEW, uri)); true } catch (_: Exception) { true }
                                    return true
                                }

                                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                                    loading = true
                                    pageError = false
                                    progress = 8
                                }

                                override fun onPageFinished(view: WebView?, url: String?) {
                                    loading = false
                                    progress = 100
                                    // Keep links opened with target=_blank/window.open inside this app.
                                    view?.evaluateJavascript(
                                        "(function(){document.querySelectorAll('a[target=_blank]').forEach(function(a){a.target='_self'});window.open=function(u){if(u){window.location.href=u}return window};})();",
                                        null
                                    )
                                }

                                override fun onReceivedError(
                                    view: WebView?,
                                    request: WebResourceRequest?,
                                    error: android.webkit.WebResourceError?
                                ) {
                                    if (request?.isForMainFrame == true) {
                                        Log.e(TAG, "Page load failed: ${request.url} / ${error?.description}")
                                        loading = false
                                        pageError = true
                                    }
                                }

                                override fun onReceivedHttpError(
                                    view: WebView?,
                                    request: WebResourceRequest?,
                                    errorResponse: android.webkit.WebResourceResponse?
                                ) {
                                    if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 0) >= 400) {
                                        Log.e(TAG, "HTTP error: ${errorResponse?.statusCode} for ${request.url}")
                                        loading = false
                                        pageError = true
                                    }
                                }
                            }

                            webChromeClient = object : WebChromeClient() {
                                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                                    progress = newProgress
                                    loading = newProgress < 100
                                }

                                override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                                    Log.d(TAG, "JS ${message.message()} at ${message.sourceId()}:${message.lineNumber()}")
                                    return true
                                }

                                override fun onCreateWindow(
                                    view: WebView?,
                                    isDialog: Boolean,
                                    isUserGesture: Boolean,
                                    resultMsg: Message?
                                ): Boolean {
                                    if (view == null || resultMsg == null) return false
                                    val popup = WebView(view.context)
                                    popup.settings.javaScriptEnabled = true
                                    popup.settings.domStorageEnabled = true
                                    popup.webViewClient = object : WebViewClient() {
                                        override fun shouldOverrideUrlLoading(child: WebView, request: WebResourceRequest): Boolean {
                                            activity.openInsideApp(request.url.toString())
                                            child.destroy()
                                            return true
                                        }
                                    }
                                    popup.webChromeClient = object : WebChromeClient() {
                                        override fun onShowFileChooser(webView: WebView?, filePathCallback: ValueCallback<Array<Uri>>?, fileChooserParams: FileChooserParams?): Boolean {
                                            return filePathCallback?.let { activity.requestFileUpload(it) } ?: false
                                        }
                                    }
                                    val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                                    transport.webView = popup
                                    resultMsg.sendToTarget()
                                    return true
                                }

                                override fun onShowFileChooser(
                                    webView: WebView?,
                                    filePathCallback: ValueCallback<Array<Uri>>?,
                                    fileChooserParams: FileChooserParams?
                                ): Boolean {
                                    if (filePathCallback == null) return false
                                    return activity.requestFileUpload(filePathCallback)
                                }
                            }

                            activity.attachWebView(this)
                            loadUrl(START_URL)
                        }
                    },
                    update = { }
                )
                if (loading && progress < 100 && !pageError) {
                    LinearProgressIndicator(
                        progress = { (progress.coerceIn(0, 100) / 100f) },
                        modifier = Modifier.fillMaxWidth().height(2.dp)
                    )
                }
                if (pageError) {
                    Box(Modifier.fillMaxSize().background(Color(0xFF050D1C)).padding(28.dp), contentAlignment = Alignment.Center) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
                            Text("ULM WorkHub লোড করা যায়নি", color = Color.White, style = MaterialTheme.typography.titleLarge)
                            Text("ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।", color = Color.LightGray)
                            Button(onClick = { pageError = false; loading = true; progress = 8; activity.reloadPage() }) { Text("আবার চেষ্টা করুন") }
                        }
                    }
                }
            }
        }
    }
}
