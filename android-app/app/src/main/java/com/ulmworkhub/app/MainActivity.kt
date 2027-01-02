package com.ulmworkhub.app

import android.app.Activity
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.content.Intent
import android.view.WindowInsets
import android.view.ViewGroup
import android.widget.FrameLayout
import android.view.WindowManager

/**
 * ULM Workhub Android shell.
 * The production website owns cover -> loading -> login -> home.
 */
class MainActivity : Activity() {
    private lateinit var webView: WebView

    companion object {
        private const val PRODUCTION_URL = "https://ulm-workhub.vercel.app/"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        window.statusBarColor = android.graphics.Color.rgb(8, 15, 29)
        window.navigationBarColor = android.graphics.Color.rgb(8, 15, 29)

        CookieManager.getInstance().setAcceptCookie(true)

        webView = WebView(this).apply {
            setBackgroundColor(android.graphics.Color.rgb(8, 15, 29))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.loadsImagesAutomatically = true
            settings.javaScriptCanOpenWindowsAutomatically = true
            settings.setSupportMultipleWindows(false)
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    val scheme = uri.scheme ?: return false
                    if (scheme == "http" || scheme == "https") return false
                    if (scheme == "mailto" || scheme == "tel") {
                        runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                        return true
                    }
                    return true
                }
            }
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        // Keep the website header below Android's status bar/notch area.
        // Android 15 enforces edge-to-edge for target SDK 35, so apply safe insets
        // to the WebView container rather than letting the header sit under system UI.
        val root = FrameLayout(this).apply {
            setBackgroundColor(android.graphics.Color.rgb(8, 15, 29))
            addView(
                webView,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
            setOnApplyWindowInsetsListener { view, insets ->
                val topInset: Int
                val bottomInset: Int
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                    val bars = insets.getInsets(
                        WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars()
                    )
                    topInset = bars.top + (6 * resources.displayMetrics.density).toInt()
                    bottomInset = bars.bottom
                } else {
                    @Suppress("DEPRECATION")
                    val top = insets.systemWindowInsetTop
                    @Suppress("DEPRECATION")
                    val bottom = insets.systemWindowInsetBottom
                    topInset = top + (6 * resources.displayMetrics.density).toInt()
                    bottomInset = bottom
                }
                view.setPadding(0, topInset, 0, bottomInset)
                insets
            }
        }
        setContentView(root)
        root.requestApplyInsets()

        if (savedInstanceState == null) {
            webView.loadUrl(PRODUCTION_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Deprecated on modern Android; retained for device back-button compatibility")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) webView.onResume()
    }

    override fun onPause() {
        if (::webView.isInitialized) webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.webChromeClient = null
            webView.webViewClient = WebViewClient()
            webView.destroy()
        }
        super.onDestroy()
    }
}
// Build refresh: official launcher branding and safe top inset.
