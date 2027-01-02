package com.ulmworkhub.app

import android.app.Activity
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.content.Intent
import android.net.Uri
import android.view.View
import android.view.WindowManager

/**
 * ULM Workhub Android shell.
 *
 * The production website owns the complete visitor journey:
 * production animation/cover -> production loading -> production login -> production home.
 * There are intentionally no native cover, login, or home screens in this APK.
 */
class MainActivity : Activity() {
    private lateinit var webView: WebView

    companion object {
        private const val PRODUCTION_URL = "https://ulm-workhub.vercel.app/"
        private val INTERNAL_HOSTS = setOf(
            "ulm-workhub.vercel.app",
            "ulm-workhub-git-main-mdmilonisashiks-projects.vercel.app"
        )
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        window.statusBarColor = android.graphics.Color.rgb(8, 15, 29)
        window.navigationBarColor = android.graphics.Color.rgb(8, 15, 29)

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(createWebViewForCookieConfig(), true)
        }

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
                    if (scheme == "http" || scheme == "https") {
                        // Keep the production site and its authentication redirects in one
                        // WebView so its Supabase session/local storage remains available.
                        return false
                    }
                    if (scheme == "mailto" || scheme == "tel") {
                        runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                        return true
                    }
                    return true
                }
            }
        }
        setContentView(webView)

        // Always enter through the production root. Do not load a native intro/login/home.
        if (savedInstanceState == null) {
            webView.loadUrl(PRODUCTION_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    // Configure third-party cookies against the actual WebView instance.
    private fun createWebViewForCookieConfig(): WebView {
        return WebView(this)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Deprecated in Android API; retained for device back-button compatibility")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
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
