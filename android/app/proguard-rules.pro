# Preserve Telegram TDLib JNI native callbacks and TL classes
-keep class org.drinkless.tdlib.** { *; }
-dontwarn org.drinkless.tdlib.**
-keep class org.drinkless.td.libcore.telegram.** { *; }
-dontwarn org.drinkless.td.libcore.telegram.**

# Preserve Nexora Capacitor plugins and WebView bridge annotations
-keep class com.nexoracloud.app.** { *; }
-keepclasseswithmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
