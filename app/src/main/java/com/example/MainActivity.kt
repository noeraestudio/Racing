package com.example

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.IOException

/**
 * Activity utama Abrizam Racing.
 * Membungkus game 3D Three.js lokal dari `assets/public/` ke dalam WebView
 * full-screen immersive (status bar & navigation bar disembunyikan).
 */
class MainActivity : ComponentActivity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val lp = window.attributes
      lp.layoutInDisplayCutoutMode =
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      window.attributes = lp
    }
    hideSystemBars()

    setContent {
      val context = LocalContext.current
      val webView = remember {
        createConfiguredWebView(context.applicationContext)
      }

      DisposableEffect(Unit) {
        onDispose {
          webView.stopLoading()
          webView.destroy()
        }
      }

      // Arahkan tombol Back Android ke popup / jeda game di dalam WebView
      BackHandler {
        webView.evaluateJavascript(
          "(window.AbrizamApp && window.AbrizamApp.onBackPressed) ? window.AbrizamApp.onBackPressed() : false;"
        ) { result ->
          if (result != "true") {
            finish()
          }
        }
      }

      AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = {
          webView.apply {
            layoutParams = ViewGroup.LayoutParams(
              ViewGroup.LayoutParams.MATCH_PARENT,
              ViewGroup.LayoutParams.MATCH_PARENT
            )
            loadUrl(START_URL)
          }
        }
      )
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideSystemBars()
  }

  private fun hideSystemBars() {
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.systemBarsBehavior =
      WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun createConfiguredWebView(appContext: android.content.Context): WebView {
    return WebView(appContext).apply {
      setBackgroundColor(Color.parseColor("#091835"))
      isHorizontalScrollBarEnabled = false
      isVerticalScrollBarEnabled = false
      overScrollMode = WebView.OVER_SCROLL_NEVER

      settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        mediaPlaybackRequiresUserGesture = false
        cacheMode = WebSettings.LOAD_DEFAULT
        allowFileAccess = false
        allowContentAccess = false
        setSupportZoom(false)
        builtInZoomControls = false
        displayZoomControls = false
        useWideViewPort = true
        loadWithOverviewMode = true
      }

      webChromeClient = WebChromeClient()
      webViewClient = LocalAssetWebViewClient(appContext)
    }
  }

  /**
   * Menyajikan file dari `assets/public/` lewat origin HTTPS virtual lokal
   * (`https://appassets.androidplatform.net/`) sehingga localStorage, Web Audio,
   * WebRTC, dan seluruh script lokal berjalan aman tanpa 404 atau CORS error.
   */
  private class LocalAssetWebViewClient(
    private val context: android.content.Context
  ) : WebViewClient() {

    override fun shouldInterceptRequest(
      view: WebView?,
      request: WebResourceRequest?
    ): WebResourceResponse? {
      val uri = request?.url ?: return null
      if (uri.scheme != "https" || uri.host != VIRTUAL_HOST) {
        return super.shouldInterceptRequest(view, request)
      }

      val rawPath = (uri.path ?: "/").removePrefix("/").ifEmpty { "index.html" }
      // Cegah path traversal
      if (rawPath.contains("..")) return null
      val assetPath = "public/$rawPath"

      return try {
        val stream = context.assets.open(assetPath)
        val mime = guessMimeType(rawPath)
        WebResourceResponse(mime, "UTF-8", stream)
      } catch (_: IOException) {
        WebResourceResponse(
          "text/plain",
          "UTF-8",
          404,
          "Not Found",
          emptyMap(),
          "".byteInputStream()
        )
      }
    }

    private fun guessMimeType(path: String): String {
      return when (path.substringAfterLast('.', "").lowercase()) {
        "html", "htm" -> "text/html"
        "js", "mjs" -> "application/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "mp3" -> "audio/mpeg"
        "ogg" -> "audio/ogg"
        "wav" -> "audio/wav"
        "wasm" -> "application/wasm"
        else -> "application/octet-stream"
      }
    }
  }

  companion object {
    private const val VIRTUAL_HOST = "appassets.androidplatform.net"
    private const val START_URL = "https://$VIRTUAL_HOST/index.html"
  }
}
