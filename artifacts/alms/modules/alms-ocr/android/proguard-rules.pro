# ML Kit discovers its component registrars from the manifest and creates
# them by reflection. R8 keeps the names but can strip the no-arg constructors
# in release builds, which leaves text recognition unable to initialize.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
-keep class com.google.mlkit.**Registrar { <init>(); }
