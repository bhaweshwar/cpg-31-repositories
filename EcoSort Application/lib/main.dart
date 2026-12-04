import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'firebase_options.dart'; // Auto-generated file from our terminal commands
import 'screens/login_screen.dart';

void main() async {
  // This ensures the Flutter engine is fully awake before starting Firebase
  WidgetsFlutterBinding.ensureInitialized();
  
  // This turns on the cloud connection
  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );
  
  runApp(const SortifyApp());
}

class SortifyApp extends StatelessWidget {
  const SortifyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Sortify - Smart Waste Segregation',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.green),
        useMaterial3: true,
      ),
      // The app will start on our Login Screen
      home: const LoginScreen(),
      debugShowCheckedModeBanner: false,
    );
  }
}