package com.ulmworkhub.app

import android.app.Activity
import android.os.Bundle
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.InputMethodManager
import android.content.Context
import android.widget.*
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.io.OutputStreamWriter
import java.util.concurrent.Executors
import java.security.MessageDigest
import java.security.SecureRandom
import android.util.Base64

class MainActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val prefs by lazy { getSharedPreferences("ulm_workhub_session", MODE_PRIVATE) }
    private val supabaseUrl = "https://vmxmkrwkwgbsvjpckeix.supabase.co"
    private val supabaseKey = "sb_publishable_M7AmLQjVdj6-1lQ2n-MjbQ_q0WOnnfk"
    private val bg = Color.rgb(8, 15, 29)
    private val panel = Color.rgb(17, 29, 48)
    private val cyan = Color.rgb(85, 221, 243)
    private val muted = Color.rgb(153, 174, 199)
    private var root: LinearLayout? = null
    private val callbackUri = "ulmworkhub://auth-callback"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = bg
        window.navigationBarColor = bg
        // Version 12 starts a clean first-install flow once after installation/update; launcher uses this same cover logo:
        // animated cover -> login -> home. Later launches keep the signed-in session.
        if (prefs.getString("intro_flow_version", "") != "12.0.0") {
            prefs.edit()
                .remove("intro_seen")
                .remove("access_token")
                .remove("refresh_token")
                .remove("email")
                .putString("intro_flow_version", "12.0.0")
                .apply()
        }
        if (intent?.data != null) {
            handleAuthCallback(intent.data!!)
        } else if (!prefs.getString("access_token", null).isNullOrBlank()) {
            showHome()
        } else if (prefs.getBoolean("intro_seen", false)) {
            showLogin()
        } else {
            showCover()
        }
    }

    private fun base(): LinearLayout {
        val scroll = ScrollView(this).apply { setBackgroundColor(bg); isFillViewport = true }
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(24), dp(28), dp(24), dp(32))
        }
        scroll.addView(col)
        setContentView(scroll)
        root = col
        return col
    }

    private fun showCover() {
        val col = base()
        col.gravity = Gravity.CENTER
        col.setPadding(dp(26), dp(26), dp(26), dp(34))
        val hero = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding(dp(24), dp(30), dp(24), dp(30)); background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(Color.rgb(17,48,82), Color.rgb(12,25,48), bg)).apply { cornerRadius = dp(30).toFloat() } }
        col.addView(hero, LinearLayout.LayoutParams(-1, dp(490)))
        val logo = ImageView(this).apply { setImageResource(R.drawable.ulm_logo); scaleType = ImageView.ScaleType.FIT_CENTER; elevation = dp(18).toFloat() }
        hero.addView(logo, LinearLayout.LayoutParams(dp(148), dp(148)).apply { bottomMargin = dp(26) })
        logo.rotationY = -20f; logo.alpha = .25f; logo.animate().rotationY(0f).alpha(1f).setDuration(950).start()
        hero.addView(label("ULM WORKHUB", 28, Color.WHITE, true).apply { gravity = Gravity.CENTER; letterSpacing = .14f })
        hero.addView(label("YOUR DIGITAL WORKSPACE", 12, cyan, true).apply { gravity = Gravity.CENTER; letterSpacing = .16f; setPadding(0,dp(12),0,dp(12)) })
        hero.addView(label("Work  •  Sell  •  Buy  •  Earn", 15, muted, false).apply { gravity = Gravity.CENTER })
        val enter = button("TAP TO ENTER WORKHUB")
        hero.addView(enter, LinearLayout.LayoutParams(-1, dp(56)).apply { topMargin = dp(38) })
        enter.setOnClickListener {
            prefs.edit().putBoolean("intro_seen", true).apply()
            if (!prefs.getString("access_token", null).isNullOrBlank()) showHome() else showLogin()
        }
        hero.alpha = 0f; hero.animate().alpha(1f).setDuration(700).start()
        col.addView(label("A smarter place to work and grow", 12, muted, false).apply { gravity = Gravity.CENTER; setPadding(0,dp(22),0,0) })
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); intent.data?.let { handleAuthCallback(it) } }

    private fun showLogin() {
        val col = base()
        val logo = ImageView(this).apply {
            setImageResource(R.drawable.ulm_logo)
            scaleType = ImageView.ScaleType.FIT_CENTER
        }
        col.addView(logo, LinearLayout.LayoutParams(dp(88), dp(88)).apply { bottomMargin = dp(16) })
        col.addView(label("ULM WORKHUB", 24, Color.WHITE, true).apply { letterSpacing = .12f })
        col.addView(label("Your digital workspace", 14, Color.rgb(153, 174, 199), false).apply { setPadding(0, dp(6), 0, dp(26)) })
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(22), dp(20), dp(22))
            background = rounded(panel, 22)
        }
        col.addView(card, LinearLayout.LayoutParams(-1, -2))
        card.addView(label("Welcome back", 23, Color.WHITE, true))
        card.addView(label("Sign in to your ULM WorkHub account", 13, Color.rgb(159, 177, 200), false).apply { setPadding(0, dp(6), 0, dp(20)) })
        val email = EditText(this).apply {
            hint = "Email address"; setSingleLine(); textSize = 15f; setTextColor(Color.WHITE); setHintTextColor(Color.GRAY)
            inputType = 33; background = rounded(Color.rgb(25, 41, 63), 12); setPadding(dp(14), 0, dp(14), 0)
        }
        val password = EditText(this).apply {
            hint = "Password"; setSingleLine(); textSize = 15f; setTextColor(Color.WHITE); setHintTextColor(Color.GRAY)
            inputType = 129; background = rounded(Color.rgb(25, 41, 63), 12); setPadding(dp(14), 0, dp(14), 0)
        }
        card.addView(email, LinearLayout.LayoutParams(-1, dp(52)).apply { bottomMargin = dp(12) })
        card.addView(password, LinearLayout.LayoutParams(-1, dp(52)).apply { bottomMargin = dp(18) })
        val login = button("Login")
        card.addView(login, LinearLayout.LayoutParams(-1, dp(52)))
        val create = TextView(this).apply { text = "Create a new account"; textSize = 14f; setTextColor(cyan); gravity = Gravity.CENTER; typeface = Typeface.DEFAULT_BOLD }
        card.addView(create, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(4) })
        create.setOnClickListener {
            val e = email.text.toString().trim(); val p = password.text.toString()
            if (e.isBlank() || !android.util.Patterns.EMAIL_ADDRESS.matcher(e).matches()) { toast("Enter a valid email address."); return@setOnClickListener }
            if (p.length < 6) { toast("Password must be at least 6 characters."); return@setOnClickListener }
            create.isEnabled = false; create.text = "Creating account…"
            worker.execute {
                val r = authPost("/auth/v1/signup", JSONObject().put("email",e).put("password",p))
                runOnUiThread { create.isEnabled = true; create.text = "Create a new account"; if (r.first) { toast("Account created. Check your email to confirm, then sign in."); } else toast(r.second) }
            }
        }
        val google = TextView(this).apply { text = "G   Continue with Google"; textSize = 14f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; typeface = Typeface.DEFAULT_BOLD; background = rounded(Color.rgb(23,38,59),14) }
        card.addView(google, LinearLayout.LayoutParams(-1, dp(52)).apply { topMargin = dp(8) })
        google.setOnClickListener { startGoogleOAuth() }
        val forgot = TextView(this).apply { text = "Forgot password?"; textSize = 12f; setTextColor(muted); gravity = Gravity.CENTER }
        card.addView(forgot, LinearLayout.LayoutParams(-1, dp(40)))
        forgot.setOnClickListener {
            val e = email.text.toString().trim()
            if (e.isBlank()) { toast("Enter your email address first."); return@setOnClickListener }
            worker.execute { val r = authPost("/auth/v1/recover", JSONObject().put("email",e)); runOnUiThread { toast(if (r.first) "Password reset email sent." else r.second) } }
        }

        login.setOnClickListener {
            val e = email.text.toString().trim()
            val p = password.text.toString()
            if (e.isBlank() || p.isBlank()) { toast("Enter your email and password."); return@setOnClickListener }
            login.isEnabled = false; login.text = "Signing in…"
            hideKeyboard()
            worker.execute {
                val result = signIn(e, p)
                runOnUiThread {
                    login.isEnabled = true; login.text = "Login"
                    if (result.first) showHome() else toast(result.second)
                }
            }
        }
        card.addView(label("Secure sign-in • Powered by Supabase Auth", 11, Color.rgb(125, 150, 178), false).apply {
            gravity = Gravity.CENTER; setPadding(0, dp(18), 0, 0)
        })
        col.addView(label("Work • Sell • Buy • Earn", 13, Color.rgb(153, 174, 199), true).apply { setPadding(0, dp(22), 0, 0) })
    }

    private fun signIn(email: String, password: String): Pair<Boolean, String> {
        return try {
            val connection = (URL("$supabaseUrl/auth/v1/token?grant_type=password").openConnection() as HttpURLConnection)
            connection.requestMethod = "POST"
            connection.connectTimeout = 15000; connection.readTimeout = 15000
            connection.setRequestProperty("apikey", supabaseKey)
            connection.setRequestProperty("Content-Type", "application/json")
            connection.doOutput = true
            val body = JSONObject().put("email", email).put("password", password)
            OutputStreamWriter(connection.outputStream).use { it.write(body.toString()) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val text = stream.bufferedReader().use { it.readText() }
            connection.disconnect()
            val json = JSONObject(text)
            if (code in 200..299 && json.has("access_token")) {
                prefs.edit().putString("access_token", json.getString("access_token"))
                    .putString("refresh_token", json.optString("refresh_token"))
                    .putString("email", email).apply()
                true to "Signed in"
            } else {
                false to (json.optString("msg").ifBlank { json.optString("message").ifBlank { "Login failed. Check your details." } })
            }
        } catch (e: Exception) {
            false to "Connection error. Please try again."
        }
    }

    private fun authPost(path: String, body: JSONObject): Pair<Boolean,String> {
        return try {
            val c = URL(supabaseUrl + path).openConnection() as HttpURLConnection
            c.requestMethod = "POST"; c.connectTimeout = 15000; c.readTimeout = 15000
            c.setRequestProperty("apikey",supabaseKey); c.setRequestProperty("Content-Type","application/json"); c.doOutput = true
            OutputStreamWriter(c.outputStream).use { it.write(body.toString()) }
            val code = c.responseCode; val stream = if (code in 200..299) c.inputStream else c.errorStream
            val raw = stream.bufferedReader().use { it.readText() }; c.disconnect()
            val j = if (raw.isBlank()) JSONObject() else JSONObject(raw)
            if (code in 200..299) true to "Success" else false to j.optString("msg").ifBlank { j.optString("message").ifBlank { "Request failed." } }
        } catch (_: Exception) { false to "Connection error. Please try again." }
    }

    private fun startGoogleOAuth() {
        try {
            val bytes = ByteArray(32); SecureRandom().nextBytes(bytes)
            val verifier = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            val digest = MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII))
            val challenge = Base64.encodeToString(digest, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            prefs.edit().putString("pkce_verifier",verifier).apply()
            val uri = Uri.parse(supabaseUrl + "/auth/v1/authorize").buildUpon().appendQueryParameter("provider","google").appendQueryParameter("redirect_to",callbackUri).appendQueryParameter("code_challenge",challenge).appendQueryParameter("code_challenge_method","s256").build()
            startActivity(Intent(Intent.ACTION_VIEW,uri))
        } catch (_: Exception) { toast("Could not open Google sign-in.") }
    }

    private fun handleAuthCallback(uri: Uri) {
        if (uri.scheme != "ulmworkhub" || uri.host != "auth-callback") return
        val code = uri.getQueryParameter("code") ?: return
        val verifier = prefs.getString("pkce_verifier",null) ?: return
        worker.execute {
            val c = URL(supabaseUrl + "/auth/v1/token?grant_type=pkce").openConnection() as HttpURLConnection
            c.requestMethod = "POST"; c.connectTimeout = 15000; c.readTimeout = 15000
            c.setRequestProperty("apikey",supabaseKey); c.setRequestProperty("Content-Type","application/json"); c.doOutput = true
            val body = JSONObject().put("auth_code",code).put("code_verifier",verifier)
            OutputStreamWriter(c.outputStream).use { it.write(body.toString()) }
            val status = c.responseCode; val stream = if (status in 200..299) c.inputStream else c.errorStream
            val raw = stream.bufferedReader().use { it.readText() }; c.disconnect()
            runOnUiThread {
                prefs.edit().remove("pkce_verifier").apply()
                if (status in 200..299) { val j = JSONObject(raw); prefs.edit().putString("access_token",j.optString("access_token")).putString("refresh_token",j.optString("refresh_token")).putString("email",j.optJSONObject("user")?.optString("email", "") ?: "").apply(); showHome() }
                else { toast("Google sign-in could not be completed. Check Supabase Google provider settings."); showLogin() }
            }
        }
    }

    private fun showHome() {
        val col = base()
        val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val logo = ImageView(this).apply { setImageResource(R.drawable.ulm_logo) }
        top.addView(logo, LinearLayout.LayoutParams(dp(48), dp(48)))
        top.addView(label("ULM Workhub", 20, Color.WHITE, true).apply { setPadding(dp(12), 0, 0, 0) }, LinearLayout.LayoutParams(0, -2, 1f))
        val profile = TextView(this).apply {
            text = "PROFILE"; setTextColor(cyan); textSize = 13f; typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(12), dp(10), dp(12), dp(10))
        }
        top.addView(profile)
        profile.setOnClickListener {
            val options = mutableListOf("My Profile", "Premium Profile", "Dashboard", "Support", "Logout")
            if (prefs.getString("email", "").equals("ulmworkhub@gmail.com", true)) options.add(0, "Owner Console")
            android.app.AlertDialog.Builder(this).setTitle(prefs.getString("email", "My account"))
                .setItems(options.toTypedArray()) { _, which ->
                    when (options[which]) {
                        "Owner Console" -> openWebsite("/admin/")
                        "My Profile" -> openWebsite("/profile.html")
                        "Premium Profile" -> openWebsite("/premium-profile.html")
                        "Dashboard" -> openWebsite("/dashboard")
                        "Support" -> openWebsite("/support.html")
                        "Logout" -> { prefs.edit().remove("access_token").remove("refresh_token").apply(); showLogin() }
                    }
                }.show()
        }
        col.addView(top, LinearLayout.LayoutParams(-1, dp(58)))
        col.addView(label("Your workspace, all in one place.", 22, Color.WHITE, true).apply { setPadding(0, dp(28), 0, dp(6)) })
        col.addView(label("Choose a WorkHub area to continue.", 13, Color.rgb(153, 174, 199), false).apply { setPadding(0, 0, 0, dp(22)) })
        val tiles = listOf(
            "Home" to "/index.html",
            "Jobs" to "/jobs.html",
            "Earn" to "/earn-hub.html",
            "Projects" to "/projects.html",
            "Marketplace" to "/marketplace.html",
            "Games" to "/games.html",
            "Wallet" to "/wallet.html",
            "Payment Center" to "/payment-center.html",
            "Dashboard" to "/dashboard",
            "Features" to "/features.html",
            "Support" to "/support.html",
            "Code Lab" to "/games.html#code-lab"
        )
        tiles.forEach { (title, path) ->
            val tile = TextView(this).apply {
                text = "$title   ›"; textSize = 16f; setTextColor(Color.WHITE); typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER_VERTICAL; setPadding(dp(18), 0, dp(18), 0); background = rounded(panel, 16)
            }
            col.addView(tile, LinearLayout.LayoutParams(-1, dp(64)).apply { bottomMargin = dp(12) })
            tile.setOnClickListener { openWebsite(path) }
        }
        col.addView(label("ULM Workhub • Version 11.0.0", 11, Color.rgb(112, 135, 163), false).apply {
            gravity = Gravity.CENTER; setPadding(0, dp(22), 0, 0)
        })
    }

    private fun openWebsite(path: String) {
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://ulm-workhub.vercel.app$path")))
    }

    private fun label(text: String, size: Int, color: Int, bold: Boolean) = TextView(this).apply {
        this.text = text; textSize = size.toFloat(); setTextColor(color)
        if (bold) typeface = Typeface.DEFAULT_BOLD
    }

    private fun button(text: String) = TextView(this).apply {
        this.text = text; textSize = 16f; typeface = Typeface.DEFAULT_BOLD
        setTextColor(Color.rgb(5, 19, 34)); gravity = Gravity.CENTER
        background = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(cyan, Color.rgb(103, 133, 255))).apply { cornerRadius = dp(14).toFloat() }
    }

    private fun rounded(color: Int, radius: Int) = GradientDrawable().apply {
        setColor(color); cornerRadius = dp(radius).toFloat()
        setStroke(dp(1), Color.rgb(40, 59, 82))
    }

    private fun hideKeyboard() {
        (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager)
            .hideSoftInputFromWindow(root?.windowToken, 0)
    }

    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    override fun onDestroy() { super.onDestroy(); worker.shutdown() }
}
