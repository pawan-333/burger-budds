package com.burgerbudds.rider

import kotlin.test.Test
import kotlin.test.assertEquals

class UrlPolicyTest {
    @Test
    fun allowsBurgerBuddsAndCashfreeHttpsInWebView() {
        assertEquals(UrlPolicy.Action.ALLOW_IN_WEBVIEW, UrlPolicy.classify("https://www.burgerbudds.in/rider"))
        assertEquals(UrlPolicy.Action.ALLOW_IN_WEBVIEW, UrlPolicy.classify("https://burgerbudds.in/rider?paymentReturn=1"))
        assertEquals(UrlPolicy.Action.ALLOW_IN_WEBVIEW, UrlPolicy.classify("https://payments.cashfree.com/order/123"))
    }

    @Test
    fun routesCallsMapsAndUpiAppsExternally() {
        assertEquals(UrlPolicy.Action.OPEN_EXTERNAL, UrlPolicy.classify("tel:+919000000000"))
        assertEquals(UrlPolicy.Action.OPEN_EXTERNAL, UrlPolicy.classify("https://www.google.com/maps/dir/?api=1&destination=26.2,78.1"))
        assertEquals(UrlPolicy.Action.OPEN_EXTERNAL, UrlPolicy.classify("https://maps.app.goo.gl/abc123"))
        assertEquals(UrlPolicy.Action.OPEN_EXTERNAL, UrlPolicy.classify("upi://pay?pa=merchant@okaxis&am=100"))
        assertEquals(UrlPolicy.Action.OPEN_EXTERNAL, UrlPolicy.classify("tez://upi/pay?pa=merchant@okaxis"))
    }

    @Test
    fun blocksUnsafeSchemesLookalikeHostsAndUserInfoSpoofing() {
        assertEquals(UrlPolicy.Action.BLOCK, UrlPolicy.classify("http://www.burgerbudds.in/rider"))
        assertEquals(UrlPolicy.Action.BLOCK, UrlPolicy.classify("javascript:alert(1)"))
        assertEquals(UrlPolicy.Action.BLOCK, UrlPolicy.classify("file:///etc/passwd"))
        assertEquals(UrlPolicy.Action.BLOCK, UrlPolicy.classify("intent://scan/#Intent;end"))
        assertEquals(UrlPolicy.Action.BLOCK, UrlPolicy.classify("https://www.burgerbudds.in@evil.com/rider"))
        assertEquals(UrlPolicy.Action.BLOCK, UrlPolicy.classify("https://evilcashfree.com/pay"))
        assertEquals(UrlPolicy.Action.BLOCK, UrlPolicy.classify("https://example.com/phish"))
        assertEquals(UrlPolicy.Action.BLOCK, UrlPolicy.classify("tel:9000000000;evil"))
    }
}
