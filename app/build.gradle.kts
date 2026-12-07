plugins {
    alias(libs.plugins.androidApplication)
    alias(libs.plugins.kotlinAndroid)
    alias(libs.plugins.kotlinCompose)
    alias(libs.plugins.chaquopy)
}
android {
    namespace = "com.anishtayin.pocketagent"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.anishtayin.pocketagent"
        minSdk = 24
        targetSdk = 34
        versionCode = 16
        versionName = "9.5.1"
        ndk { abiFilters += "arm64-v8a" }
    }
    signingConfigs { create("envRelease") {
        val ks = System.getenv("KEYSTORE_FILE")
        if (ks != null) { storeFile=file(ks); storePassword=System.getenv("KEYSTORE_PASSWORD"); keyAlias=System.getenv("KEY_ALIAS"); keyPassword=System.getenv("KEY_PASSWORD") }
    } }
    buildTypes { release { isMinifyEnabled=false; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"),"proguard-rules.pro"); if(System.getenv("KEYSTORE_FILE")!=null) signingConfig=signingConfigs.getByName("envRelease") } }
    compileOptions { sourceCompatibility=JavaVersion.VERSION_17; targetCompatibility=JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget="17" }
    buildFeatures { compose=true }
    composeOptions { kotlinCompilerExtensionVersion="1.5.14" }
    packaging { resources { excludes += "/META-INF/{AL2.0,LGPL2.1}" } }
}
dependencies {
    implementation(libs.androidx.core.ktx); implementation(libs.androidx.lifecycle.runtime.ktx); implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom)); implementation(libs.androidx.compose.ui); implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview); implementation(libs.androidx.compose.material3); implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.okhttp); implementation(libs.kotlinx.coroutines.android); debugImplementation(libs.androidx.compose.ui.tooling)
    implementation("androidx.documentfile:documentfile:1.0.1"); implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("com.google.mlkit:text-recognition:16.0.1"); implementation("com.google.mlkit:text-recognition-chinese:16.0.1")
    implementation("com.google.mlkit:text-recognition-japanese:16.0.1"); implementation("com.google.mlkit:text-recognition-korean:16.0.1")
    implementation("com.google.mlkit:text-recognition-devanagari:16.0.1")
}
