package com.ulmworkhub.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val Navy = Color(0xFF07162F)
private val Blue = Color(0xFF126BDB)
private val Cyan = Color(0xFF21D4E8)
private val SurfaceDark = Color(0xFF102542)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { WorkhubApp() }
    }
}

private data class HubModule(val name: String, val detail: String, val icon: ImageVector)

@Composable
private fun WorkhubApp() {
    var entered by remember { mutableStateOf(false) }
    var signedIn by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var selected by remember { mutableStateOf("Home") }
    val previousScreens = remember { mutableStateListOf<String>() }

    fun goBack() {
        when {
            previousScreens.isNotEmpty() -> selected = previousScreens.removeAt(previousScreens.lastIndex)
            selected != "Home" -> selected = "Home"
            signedIn -> { signedIn = false; selected = "Home" }
            entered -> entered = false
        }
    }

    fun navigateTo(destination: String) {
        if (destination != selected) {
            previousScreens.add(selected)
            selected = destination
        }
    }

    BackHandler(enabled = entered) { goBack() }

    val modules = listOf(
        HubModule("Jobs", "Find opportunities", Icons.Default.Work),
        HubModule("Earn", "Tasks and rewards", Icons.Default.CurrencyExchange),
        HubModule("Projects", "Manage your work", Icons.Default.Folder),
        HubModule("Marketplace", "Buy and sell", Icons.Default.Storefront),
        HubModule("Games", "Play and enjoy", Icons.Default.SportsEsports),
        HubModule("Wallet", "Your balance", Icons.Default.AccountBalanceWallet),
        HubModule("Payment Center", "Payments and payouts", Icons.Default.Payments),
        HubModule("Dashboard", "Your activity", Icons.Default.Dashboard),
        HubModule("Features", "Explore Workhub", Icons.Default.Apps),
        HubModule("Profile", "Your public profile", Icons.Default.Person),
        HubModule("Premium Profile", "Upgrade your profile", Icons.Default.WorkspacePremium),
        HubModule("Support", "Get help", Icons.Default.SupportAgent),
        HubModule("Code Lab", "Build and learn", Icons.Default.Code)
    )
    MaterialTheme(colorScheme = darkColorScheme(
        primary = Cyan, secondary = Blue, background = Navy, surface = SurfaceDark,
        onPrimary = Navy, onBackground = Color.White, onSurface = Color.White
    )) {
        Surface(Modifier.fillMaxSize(), color = Navy) {
            when {
                !entered -> WelcomeScreen { entered = true }
                !signedIn -> LoginScreen(
                    email, { email = it }, password, { password = it },
                    onBack = ::goBack,
                    onContinue = { if (email.isNotBlank() && password.isNotBlank()) signedIn = true }
                )
                else -> HomeScreen(modules, selected, ::navigateTo, ::goBack)
            }
        }
    }
}

@Composable
private fun Brand(modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(48.dp).background(Brush.linearGradient(listOf(Blue, Cyan)), CircleShape), contentAlignment = Alignment.Center) {
            Icon(Icons.Default.Public, null, tint = Color.White, modifier = Modifier.size(32.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column {
            Text("ULM WORKHUB", fontWeight = FontWeight.ExtraBold, fontSize = 19.sp, color = Color.White)
            Text("WORK • SELL • BUY • PLAY • EARN", fontSize = 9.sp, color = Cyan, letterSpacing = 1.sp)
        }
    }
}

@Composable
private fun WelcomeScreen(onEnter: () -> Unit) {
    Column(
        Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF0B2B57), Navy, Color(0xFF050C1A)))).padding(28.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center
    ) {
        Brand()
        Spacer(Modifier.height(54.dp))
        Box(Modifier.size(170.dp).background(Brush.radialGradient(listOf(Color(0xFF1E9EEB), Color(0xFF123F81), Navy)), CircleShape), contentAlignment = Alignment.Center) {
            Icon(Icons.Default.Public, null, tint = Color.White, modifier = Modifier.size(112.dp))
        }
        Spacer(Modifier.height(34.dp))
        Text("YOUR DIGITAL\nWORK HUB", fontSize = 34.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, lineHeight = 40.sp, color = Color.White)
        Spacer(Modifier.height(12.dp))
        Text("One place to work, create, connect and grow.", color = Color(0xFFB9CBE3), textAlign = TextAlign.Center)
        Spacer(Modifier.height(44.dp))
        Button(onClick = onEnter, modifier = Modifier.fillMaxWidth().height(56.dp), shape = RoundedCornerShape(18.dp)) {
            Text("TAP TO ENTER WORKHUB", fontWeight = FontWeight.Bold)
            Spacer(Modifier.width(8.dp)); Icon(Icons.Default.ArrowForward, null)
        }
    }
}

@Composable
private fun LoginScreen(email: String, onEmail: (String) -> Unit, password: String, onPassword: (String) -> Unit, onBack: () -> Unit, onContinue: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(24.dp)) {
        IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, "Back", tint = Cyan) }
        Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Brand()
            Spacer(Modifier.height(38.dp))
            Text("Welcome back", fontSize = 28.sp, fontWeight = FontWeight.Bold)
            Text("Sign in to your ULM Workhub account", color = Color(0xFFB9CBE3))
            Spacer(Modifier.height(28.dp))
            OutlinedTextField(email, onEmail, Modifier.fillMaxWidth(), label = { Text("Email address") }, singleLine = true)
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(password, onPassword, Modifier.fillMaxWidth(), label = { Text("Password") }, singleLine = true)
            Spacer(Modifier.height(20.dp))
            Button(onClick = onContinue, modifier = Modifier.fillMaxWidth().height(52.dp)) { Text("Continue") }
            Spacer(Modifier.height(14.dp))
            Text("Google sign-in and live Supabase authentication need to be connected before release.", color = Color(0xFFFFD58A), fontSize = 12.sp, textAlign = TextAlign.Center)
            Text("This preview uses a local demo sign-in only.", color = Color(0xFF9FB2CA), fontSize = 11.sp)
        }
    }
}

@Composable
private fun HomeScreen(modules: List<HubModule>, selected: String, onSelect: (String) -> Unit, onBack: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal = 18.dp)) {
        Spacer(Modifier.height(12.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, "Previous screen", tint = Cyan) }
            Brand(Modifier.weight(1f))
            IconButton(onClick = { onSelect("Profile") }) { Icon(Icons.Default.AccountCircle, null, tint = Cyan, modifier = Modifier.size(32.dp)) }
        }
        Spacer(Modifier.height(24.dp))
        Text("THE 2026 DIGITAL WORK HUB", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.3.sp)
        Text(if (selected == "Home") "Welcome to Workhub" else selected, fontSize = 28.sp, fontWeight = FontWeight.ExtraBold)
        Text(if (selected == "Home") "Everything you need, in one place." else "Use Back to return to the previous section.", color = Color(0xFFB9CBE3))
        Spacer(Modifier.height(20.dp))
        LazyVerticalGrid(columns = GridCells.Fixed(2), contentPadding = PaddingValues(bottom = 24.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(modules) { item ->
                Card(
                    modifier = Modifier.fillMaxWidth().height(132.dp).clickable { onSelect(item.name) },
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = SurfaceDark)
                ) {
                    Column(Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.SpaceBetween) {
                        Icon(item.icon, null, tint = Cyan, modifier = Modifier.size(28.dp))
                        Column {
                            Text(item.name, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            Text(item.detail, color = Color(0xFF9FB2CA), fontSize = 10.sp)
                        }
                    }
                }
            }
        }
    }
}
