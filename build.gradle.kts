plugins {
    alias(libs.plugins.paperPlugin)
}

repositories {
    mavenCentral()
}

paperPlugin {
    paper(libs.platform.paper)
    jarName = "OOBTeleporter-${project.version}"
}

tests {
    junit(libs.junit.bom)
    mockito(libs.mockito)
}

dependencies {
    testImplementation(libs.junit.jupiter)
}
