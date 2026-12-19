// Tes untuk PaymentText.kt (pembaca notifikasi pembayaran dan kalimat suara).
// Jalankan: gradle -p tests/kotlin test
plugins {
    kotlin("jvm") version "2.2.10"
}

repositories { mavenCentral() }

sourceSets {
    main {
        kotlin.srcDir("../../plugins/wara/android/src/main/java")
        kotlin.include("id/wara/plugin/PaymentText.kt")
    }
}

dependencies {
    testImplementation(kotlin("test"))
}

tasks.test { useJUnitPlatform() }
