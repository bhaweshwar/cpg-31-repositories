import 'package:flutter/material.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';

class RewardsScreen extends StatelessWidget {
  RewardsScreen({super.key});

  final String _uid = FirebaseAuth.instance.currentUser!.uid;

  Future<void> _redeemReward(BuildContext context, String itemName, int cost, int currentPoints) async {
    if (currentPoints < cost) return; // Button is disabled anyway, but good for security

    try {
      await FirebaseFirestore.instance.collection('users').doc(_uid).update({
        'reward_points': FieldValue.increment(-cost),
      });

      if (!context.mounted) return;
      
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Row(
            children: [
              const Icon(Icons.check_circle, color: Colors.white),
              const SizedBox(width: 10),
              Text('Successfully redeemed: $itemName!'),
            ],
          ),
          backgroundColor: Colors.green.shade600,
          behavior: SnackBarBehavior.floating,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        ),
      );
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Error: $e'), backgroundColor: Colors.red));
    }
  }

  // --- PREMIUM REWARD CARD WIDGET ---
  Widget _buildPremiumRewardCard(BuildContext context, String title, String subtitle, int cost, int currentPoints, IconData icon) {
    bool canAfford = currentPoints >= cost;

    return Container(
      margin: const EdgeInsets.only(bottom: 16, left: 20, right: 20),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(color: Colors.grey.withOpacity(0.1), blurRadius: 15, offset: const Offset(0, 5)),
        ],
      ),
      child: Row(
        children: [
          // Styled Icon Container
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: canAfford ? Colors.green.shade50 : Colors.grey.shade100,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, color: canAfford ? Colors.green : Colors.grey.shade400, size: 28),
          ),
          const SizedBox(width: 16),
          
          // Text Details
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.black87)),
                const SizedBox(height: 4),
                Text(subtitle, style: TextStyle(fontSize: 13, color: Colors.grey.shade600, height: 1.2)),
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: canAfford ? Colors.green.shade50 : Colors.grey.shade100,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    '$cost Points', 
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: canAfford ? Colors.green.shade700 : Colors.grey.shade500),
                  ),
                ),
              ],
            ),
          ),
          
          // Modern Action Button
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: canAfford ? Colors.green : Colors.grey.shade200,
              foregroundColor: canAfford ? Colors.white : Colors.grey.shade400,
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            ),
            onPressed: canAfford ? () => _redeemReward(context, title, cost, currentPoints) : null,
            child: const Text('Redeem', style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.grey.shade50,
      appBar: AppBar(
        title: const Text('Rewards Store', style: TextStyle(fontWeight: FontWeight.bold)),
        backgroundColor: Colors.green,
        foregroundColor: Colors.white,
        elevation: 0,
      ),
      body: StreamBuilder<DocumentSnapshot>(
        stream: FirebaseFirestore.instance.collection('users').doc(_uid).snapshots(),
        builder: (context, snapshot) {
          if (!snapshot.hasData || !snapshot.data!.exists) {
            return const Center(child: CircularProgressIndicator(color: Colors.green));
          }

          var userData = snapshot.data!.data() as Map<String, dynamic>;
          int currentPoints = userData['reward_points'] ?? 0;

          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Premium Gradient Header Card
              Container(
                margin: const EdgeInsets.all(20),
                padding: const EdgeInsets.all(28),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [Colors.green.shade600, Colors.green.shade400],
                  ),
                  borderRadius: BorderRadius.circular(24),
                  boxShadow: [
                    BoxShadow(color: Colors.green.withOpacity(0.3), blurRadius: 20, offset: const Offset(0, 10)),
                  ],
                ),
                child: Column(
                  children: [
                    const Text('Available Balance', style: TextStyle(color: Colors.white70, fontSize: 16, fontWeight: FontWeight.w500)),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.stars, color: Colors.amber, size: 36),
                        const SizedBox(width: 10),
                        Text(
                          '$currentPoints',
                          style: const TextStyle(color: Colors.white, fontSize: 48, fontWeight: FontWeight.w900, letterSpacing: -1),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              
              const Padding(
                padding: EdgeInsets.only(left: 24, bottom: 12),
                child: Text('Redeem Options', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: Colors.black87)),
              ),
              
              // The Store Items List
              Expanded(
                child: ListView(
                  physics: const BouncingScrollPhysics(), // Gives a nice iOS-style bounce when scrolling
                  children: [
                    _buildPremiumRewardCard(context, 'Plant a Tree', 'Get a digital certificate of donation', 100, currentPoints, Icons.park),
                    _buildPremiumRewardCard(context, 'Free Trash Bags', 'A biodegradable roll delivered on next pickup', 250, currentPoints, Icons.shopping_bag_outlined),
                    _buildPremiumRewardCard(context, '5% Bill Discount', 'Applied automatically to your municipal waste bill', 500, currentPoints, Icons.receipt_long),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}