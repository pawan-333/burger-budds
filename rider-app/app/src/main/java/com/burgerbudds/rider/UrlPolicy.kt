package com.burgerbudds.rider

import java.net.URI

/**
 * Classifies WebView navigation URLs so Rider sessions stay locked to Burger Budds
 * while phone calls, Maps navigation, and UPI app handoffs open externally.
 */
object UrlPolicy {
    const val RIDER_HOME_URL = "https://www.burgerbudds.in/rider"

    private val TRUSTED_WEB_HOSTS = setOf("www.burgerbudds.in", "burgerbudds.in")
    private val MAPS_HOSTS = setOf("maps.google.com", "maps.app.goo.gl")
    private val UPI_SCHEMES = setOf("upi", "tez", "phonepe", "paytmmp", "bhim", "gpay")
    private val TEL_PATTERN = Regex("^[+0-9#*\\-() ]{3,24}$")

    enum class Action {
        ALLOW_IN_WEBVIEW,
        OPEN_EXTERNAL,
        BLOCK,
    }

    fun classify(rawUrl: String?): Action {
        val trimmed = rawUrl?.trim().orEmpty()
        if (trimmed.isEmpty() || trimmed.length > 4096) return Action.BLOCK

        val uri = try {
            URI(trimmed)
        } catch (_: Exception) {
            return Action.BLOCK
        }

        val scheme = uri.scheme?.lowercase() ?: return Action.BLOCK

        if (scheme == "tel") {
            val number = trimmed.substringAfter(":", "").trim()
            return if (TEL_PATTERN.matches(number)) Action.OPEN_EXTERNAL else Action.BLOCK
        }

        if (scheme == "geo" || scheme in UPI_SCHEMES) {
            return Action.OPEN_EXTERNAL
        }

        if (scheme != "https" || uri.userInfo != null) {
            return Action.BLOCK
        }

        val host = uri.host?.lowercase() ?: return Action.BLOCK
        val rawPath = uri.rawPath.orEmpty()

        if (host in MAPS_HOSTS || (host == "www.google.com" && rawPath.startsWith("/maps"))) {
            return Action.OPEN_EXTERNAL
        }

        if (host in TRUSTED_WEB_HOSTS || host == "cashfree.com" || host.endsWith(".cashfree.com")) {
            return Action.ALLOW_IN_WEBVIEW
        }

        return Action.BLOCK
    }
}
