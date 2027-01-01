package com.ulm.workhub

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : Activity() {
    private val prefs by lazy { getSharedPreferences("ulm_workhub", MODE_PRIVATE) }
    private val supabaseUrl = "https://vmxmkrwkwgbsvjpckeix.supabase.co"
    // Public publishable key used by the web client; never place a service-role key in an app.
    private val publishableKey = "sb_publishable_M7AmLQjVdj6-1lQ2n-MjbQ_q0WOnnfk"
    private val bg = Color.rgb(7, 12, 24)
    private val panel = Color.rgb(17, 28, 45)
    private val cyan = Color.rgb(73, 222, 245)
    private val white = Color.rgb(244, 249, 255)
    private val muted = Color.rgb(158, 178, 201)
    private val handler = Handler(Looper.getMainLooper())
    private var busy = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = bg
        window.navigationBarColor = bg
        window.decorView.systemUiVisibility = 0
        if (!prefs.getString("access_token", null).isNullOrBlank()) {
            showHome()
        } else if (prefs.getBoolean("intro_seen", false)) {
            showLogin()
        } else {
            showWelcome()
        }
    }

    private fun base(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(22), dp(24), dp(22), dp(28))
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(Color.rgb(13, 27, 53), bg, Color.rgb(5, 9, 18))
            )
        }
    }

    private fun shell(content: LinearLayout) {
        val scroll = ScrollView(this).apply { isFillViewport = true; addView(content) }
        setContentView(scroll)
    }

    private fun showWelcome() {
        val root = base()
        root.gravity = Gravity.CENTER
        val mark = label("ULM", 42, cyan, true).apply { gravity = Gravity.CENTER }
        mark.animate().scaleX(1.08f).scaleY(1.08f).setDuration(1100).withEndAction {
            mark.animate().scaleX(1f).scaleY(1f).setDuration(1100).start()
        }.start()
        root.addView(mark, match())
        root.addView(label("WORKHUB", 26, white, true).apply { gravity = Gravity.CENTER }, match())
        root.addView(label("THE DIGITAL WORK HUB", 12, muted, true).apply {
            gravity = Gravity.CENTER
            letterSpacing = .22f
            setPadding(0, dp(8), 0, dp(30))
        }, match())
        root.addView(label("Work. Sell. Buy. Play. Earn.", 16, white, false).apply {
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(36))
        }, match())
        val enter = button("TAP TO ENTER WORKHUB")
        root.addView(enter, match())
        enter.setOnClickListener {
            prefs.edit().putBoolean("intro_seen", true).apply()
            showLogin()
        }
        shell(root)
        handler.postDelayed({
            if (!prefs.getBoolean("intro_seen", false) && !isFinishing) {
                prefs.edit().putBoolean("intro_seen", true).apply()
                showLogin()
            }
        }, 4300)
    }

    private fun showLogin() {
        val root = base()
        root.addView(label("ULM WORKHUB", 26, cyan, true), match())
        root.addView(label("Welcome back", 30, white, true).apply {
            setPadding(0, dp(28), 0, dp(4))
        }, match())
        root.addView(label("Sign in to your WorkHub account", 14, muted, false), match())
        val email = field("Email address", false)
        val password = field("Password", true)
        root.addView(email, match())
        root.addView(password, match())
        val login = button("LOGIN")
        root.addView(login, match())
        val register = button("CREATE ACCOUNT")
        root.addView(register, match())
        root.addView(label("Secure sign-in with Supabase Auth. Your password is not stored in this app.", 11, muted, false).apply {
            setPadding(0, dp(18), 0, 0)
        }, match())
        login.setOnClickListener {
            val e = email.text.toString().trim()
            val p = password.text.toString()
            if (e.isBlank() || p.isBlank()) { message("Enter your email and password."); return@setOnClickListener }
            authenticate(e, p, false, login)
        }
        register.setOnClickListener {
            val e = email.text.toString().trim()
            val p = password.text.toString()
            if (e.isBlank() || p.length < 8) { message("Enter an email and a password with at least 8 characters."); return@setOnClickListener }
            authenticate(e, p, true, register)
        }
        shell(root)
    }

    private fun authenticate(email: String, password: String, signup: Boolean, source: Button) {
        if (busy) return
        busy = true
        source.isEnabled = false
        source.text = if (signup) "CREATING ACCOUNT…" else "SIGNING IN…"
        Thread {
            var success = false
            var resultMessage = "Connection failed. Check your internet and try again."
            var accessToken: String? = null
            var refreshToken: String? = null
            try {
                val endpoint = if (signup) "$supabaseUrl/auth/v1/signup" else "$supabaseUrl/auth/v1/token?grant_type=password"
                val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 15000
                    readTimeout = 15000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("apikey", publishableKey)
                }
                val payload = JSONObject().put("email", email).put("password", password)
                conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
                val json = if (body.isNotBlank()) JSONObject(body) else JSONObject()
                if (code in 200..299) {
                    accessToken = json.optString("access_token").takeIf { it.isNotBlank() }
                    refreshToken = json.optString("refresh_token").takeIf { it.isNotBlank() }
                    if (signup && accessToken == null) {
                        success = true
                        resultMessage = "Account created. Check your email if confirmation is required, then sign in."
                    } else if (accessToken != null) {
                        success = true
                        resultMessage = "Signed in successfully."
                    } else {
                        resultMessage = "Account created. Please sign in."
                    }
                } else {
                    resultMessage = json.optString("msg", json.optString("message", json.optString("error_description", "Authentication failed ($code).")))
                }
                conn.disconnect()
            } catch (e: Exception) {
                resultMessage = e.message ?: resultMessage
            }
            runOnUiThread {
                busy = false
                source.isEnabled = true
                source.text = if (signup) "CREATE ACCOUNT" else "LOGIN"
                if (success && accessToken != null) {
                    prefs.edit().putString("access_token", accessToken).putString("refresh_token", refreshToken).putString("email", email).apply()
                    showHome()
                } else {
                    message(resultMessage)
                }
            }
        }.start()
    }

    private fun showHome() {
        val root = base()
        val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val brand = label("ULM WORKHUB", 20, cyan, true)
        top.addView(brand, LinearLayout.LayoutParams(0, dp(52), 1f))
        val profile = button("PROFILE")
        top.addView(profile)
        profile.setOnClickListener {
            AlertDialog.Builder(this).setTitle(prefs.getString("email", "My account"))
                .setItems(arrayOf("My Profile", "Premium Profile", "Dashboard", "Logout")) { _, which ->
                    when (which) {
                        0 -> openPage("profile.html")
                        1 -> openPage("premium-profile.html")
                        2 -> openPage("dashboard.html")
                        3 -> { prefs.edit().clear().putBoolean("intro_seen", true).apply(); showLogin() }
                    }
                }.show()
        }
        root.addView(top, match())
        root.addView(label("Your workspace, in one place.", 24, white, true).apply {
            setPadding(0, dp(22), 0, dp(8))
        }, match())
        root.addView(label("Choose a WorkHub area to continue.", 13, muted, false), match())
        val items = listOf(
            Triple("Jobs", "Find work and opportunities", "jobs.html"),
            Triple("Earn", "Explore earning activities", "earn-hub.html"),
            Triple("Projects", "Manage projects and proposals", "projects.html"),
            Triple("Marketplace", "Buy and sell digital products", "marketplace.html"),
            Triple("Games", "Play skill games and challenges", "games.html"),
            Triple("Wallet", "Balances and transactions", "wallet.html"),
            Triple("Payment Center", "Payment and payout tools", "payment-center.html"),
            Triple("Dashboard", "Your activity overview", "dashboard.html"),
            Triple("Features", "Explore WorkHub features", "features.html"),
            Triple("Support", "Help and support center", "support.html"),
            Triple("Code Lab", "Build and experiment", "games.html#code-lab")
        )
        items.forEach { item ->
            val tile = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(16), dp(14), dp(16), dp(14))
                background = rounded(panel, 18, Color.rgb(45, 67, 93))
                setOnClickListener { openPage(item.third) }
            }
            tile.addView(label(item.first, 17, white, true), match())
            tile.addView(label(item.second, 12, muted, false).apply { setPadding(0, dp(4), 0, 0) }, match())
            val lp = LinearLayout.LayoutParams(-1, -2)
            lp.topMargin = dp(10)
            root.addView(tile, lp)
        }
        root.addView(label("Native WorkHub interface • Offline workspace shell", 11, muted, false).apply {
            gravity = Gravity.CENTER
            setPadding(0, dp(24), 0, 0)
        }, match())
        shell(root)
    }

    private fun openPage(path: String) {
        val url = "https://ulm-workhub.vercel.app/$path"
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }

    private fun field(hint: String, secret: Boolean): EditText {
        return EditText(this).apply {
            this.hint = hint
            setHintTextColor(muted)
            setTextColor(white)
            textSize = 15f
            inputType = if (secret) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                        else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            setPadding(dp(15), dp(12), dp(15), dp(12))
            background = rounded(panel, 12, Color.rgb(57, 82, 111))
            val lp = LinearLayout.LayoutParams(-1, dp(54))
            lp.topMargin = dp(14)
            layoutParams = lp
        }
    }

    private fun label(text: String, size: Int, color: Int, bold: Boolean): TextView =
        TextView(this).apply {
            this.text = text
            textSize = size.toFloat()
            setTextColor(color)
            if (bold) typeface = Typeface.create("sans-serif", Typeface.BOLD)
        }

    private fun button(text: String): Button = Button(this).apply {
        this.text = text
        textSize = 13f
        setTextColor(Color.rgb(4, 20, 30))
        typeface = Typeface.create("sans-serif", Typeface.BOLD)
        background = rounded(cyan, 13, cyan)
        isAllCaps = false
        val lp = LinearLayout.LayoutParams(-1, dp(52))
        lp.topMargin = dp(14)
        layoutParams = lp
    }

    private fun rounded(color: Int, radius: Int, stroke: Int): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(radius).toFloat()
            setStroke(dp(1), stroke)
        }

    private fun message(text: String) {
        AlertDialog.Builder(this).setMessage(text).setPositiveButton("OK", null).show()
    }

    private fun match() = LinearLayout.LayoutParams(-1, -2)
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
}