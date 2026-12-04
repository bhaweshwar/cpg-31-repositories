import 'package:flutter/material.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'login_screen.dart';
import 'rewards_screen.dart';

class UserDashboard extends StatefulWidget {
  final String userEmail;
  const UserDashboard({super.key, required this.userEmail});

  @override
  State<UserDashboard> createState() => _UserDashboardState();
}

class _UserDashboardState extends State<UserDashboard> {
  final String _uid = FirebaseAuth.instance.currentUser!.uid;
  final TextEditingController _binIdController = TextEditingController();
  bool _isRequestingPickup = false;

  @override
  void initState() {
    super.initState();
  }

  @override
  void dispose() {
    _binIdController.dispose();
    super.dispose();
  }

  void _logout() async {
    await FirebaseAuth.instance.signOut();
    if (!mounted) return;
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (context) => const LoginScreen()),
    );
  }

  Future<String?> _linkBinToUser(String rawBinId) async {
    final binId = rawBinId.trim().toUpperCase();
    if (binId.isEmpty) {
      return 'Please enter a valid Bin ID (e.g., ECOSORT_001).';
    }

    final firestore = FirebaseFirestore.instance;
    final binRef = firestore.collection('bins').doc(binId);

    try {
      final binSnap = await binRef.get();
      if (!binSnap.exists) {
        return "Bin '$binId' not found. Check the serial ID on your device.";
      }

      final binData = binSnap.data() as Map<String, dynamic>;
      final existingOwner = binData['ownerUid'] as String?;

      // Ensure 1-to-1 exclusivity: block if another user already owns this bin
      if (existingOwner != null &&
          existingOwner.isNotEmpty &&
          existingOwner != _uid) {
        return 'This bin is already linked to another household account.';
      }

      // Atomically bind the user and bin documents together
      final batch = firestore.batch();
      batch.set(
        firestore.collection('users').doc(_uid),
        {'binId': binId},
        SetOptions(merge: true),
      );
      batch.set(
        binRef,
        {'ownerUid': _uid},
        SetOptions(merge: true),
      );

      await batch.commit();
      return null; // Null indicates pairing succeeded
    } catch (e) {
      return 'Failed to link bin: $e';
    }
  }

  void _showFeedbackDialog() {
    final TextEditingController messageController = TextEditingController();
    final List<String> categories = [
      'Hardware / Sensor Fault',
      'Wrong Waste Classification',
      'Pickup Delay',
      'App Issue',
      'General Feedback',
    ];
    String selectedCategory = categories.first;
    String? errorText;
    bool isSubmitting = false;

    showDialog(
      context: context,
      builder: (dialogContext) {
        return StatefulBuilder(
          builder: (context, setDialogState) {
            return AlertDialog(
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(20),
              ),
              title: const Row(
                children: [
                  Icon(Icons.support_agent, color: Colors.green),
                  SizedBox(width: 8),
                  Text(
                    'Feedback & Complaints',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                  ),
                ],
              ),
              content: SizedBox(
                width: 400,
                child: SingleChildScrollView(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Submitting as ${widget.userEmail}',
                        style: TextStyle(
                          fontSize: 12,
                          color: Colors.grey.shade600,
                        ),
                      ),
                      const SizedBox(height: 16),
                      DropdownButtonFormField<String>(
                        value: selectedCategory,
                        decoration: InputDecoration(
                          labelText: 'Issue Category',
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        items: categories.map((category) {
                          return DropdownMenuItem(
                            value: category,
                            child: Text(category),
                          );
                        }).toList(),
                        onChanged: isSubmitting
                            ? null
                            : (val) {
                                if (val != null) {
                                  setDialogState(() => selectedCategory = val);
                                }
                              },
                      ),
                      const SizedBox(height: 16),
                      TextField(
                        controller: messageController,
                        maxLines: 4,
                        enabled: !isSubmitting,
                        decoration: InputDecoration(
                          labelText: 'Describe your issue or feedback',
                          hintText:
                              'e.g., Wet waste sensor reading seems stuck at 0%...',
                          alignLabelWithHint: true,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                          errorText: errorText,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              actions: [
                TextButton(
                  onPressed: isSubmitting
                      ? null
                      : () => Navigator.pop(dialogContext),
                  child: const Text('Cancel'),
                ),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.green,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  onPressed: isSubmitting
                      ? null
                      : () async {
                          final trimmedMessage = messageController.text.trim();
                          if (trimmedMessage.isEmpty) {
                            setDialogState(() {
                              errorText = 'Please enter a message before submitting.';
                            });
                            return;
                          }

                          setDialogState(() {
                            isSubmitting = true;
                            errorText = null;
                          });

                          try {
                            final firestore = FirebaseFirestore.instance;
                            // Fetch the user's paired binId so admin knows which hardware unit is affected
                            final userDoc = await firestore
                                .collection('users')
                                .doc(_uid)
                                .get();
                            final assignedBinId =
                                (userDoc.data()?['binId'] as String?) ??
                                    'UNASSIGNED';

                            await firestore.collection('complaints').add({
                              'user_id': _uid,
                              'user_email': widget.userEmail,
                              'bin_id': assignedBinId,
                              'category': selectedCategory,
                              'message': trimmedMessage,
                              'status': 'open',
                              'created_at': FieldValue.serverTimestamp(),
                            });

                            if (!mounted) return;
                            Navigator.pop(dialogContext);
                            ScaffoldMessenger.of(this.context).showSnackBar(
                              const SnackBar(
                                content: Text(
                                  'Submitted! Admin has received your report.',
                                ),
                                backgroundColor: Colors.green,
                              ),
                            );
                          } catch (e) {
                            if (context.mounted) {
                              setDialogState(() {
                                isSubmitting = false;
                                errorText = 'Failed to submit: $e';
                              });
                            }
                          }
                        },
                  child: isSubmitting
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Text('Submit'),
                ),
              ],
            );
          },
        );
      },
    );
  }

  Future<void> _requestPickup(String binId) async {
    setState(() => _isRequestingPickup = true);
    try {
      await FirebaseFirestore.instance.collection('pickup_requests').add({
        'user_id': _uid,
        'email': widget.userEmail,
        'bin_id': binId,
        'requested_at': FieldValue.serverTimestamp(),
        'status': 'pending',
      });

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Pickup requested! Admin notified.'),
          backgroundColor: Colors.blue,
        ),
      );

      await Future.delayed(const Duration(seconds: 3));

      // Reset the paired bin's nested fillLevels schema and reward the user
      await FirebaseFirestore.instance.collection('bins').doc(binId).update({
        'fillLevels': {
          'dry': 0,
          'ewaste': 0,
          'metal': 0,
          'wet': 0,
        },
      });
      await FirebaseFirestore.instance.collection('users').doc(_uid).update({
        'reward_points': FieldValue.increment(50),
      });

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Bins collected! You earned 50 Points 🌟'),
          backgroundColor: Colors.green,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error: $e'), backgroundColor: Colors.red),
      );
    } finally {
      if (mounted) setState(() => _isRequestingPickup = false);
    }
  }

  Widget _buildBinPairingCard() {
    String? errorMessage;
    bool isLinking = false;

    return StatefulBuilder(
      builder: (context, setCardState) {
        return Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24.0),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 420),
              padding: const EdgeInsets.all(24.0),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(
                    color: Colors.grey.withOpacity(0.12),
                    blurRadius: 15,
                    offset: const Offset(0, 5),
                  ),
                ],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Icon(
                    Icons.qr_code_scanner,
                    size: 52,
                    color: Colors.green,
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Link Your EcoSort Bin',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Enter the serial ID printed on your physical bin to pair it exclusively with your account.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Colors.grey.shade600, fontSize: 14),
                  ),
                  const SizedBox(height: 24),
                  TextField(
                    controller: _binIdController,
                    textCapitalization: TextCapitalization.characters,
                    decoration: InputDecoration(
                      labelText: 'Bin Serial ID',
                      hintText: 'ECOSORT_001',
                      prefixIcon: const Icon(Icons.delete_outline),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      errorText: errorMessage,
                    ),
                  ),
                  const SizedBox(height: 20),
                  ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.green,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    onPressed: isLinking
                        ? null
                        : () async {
                            setCardState(() {
                              isLinking = true;
                              errorMessage = null;
                            });
                            final result = await _linkBinToUser(
                              _binIdController.text,
                            );
                            if (context.mounted) {
                              setCardState(() {
                                isLinking = false;
                                errorMessage = result;
                              });
                            }
                          },
                    child: isLinking
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Text(
                            'Pair Bin to Account',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildBinCard(
    String title,
    int level,
    Color normalColor,
    IconData icon,
  ) {
    bool isFull = level >= 80;
    Color activeColor = isFull ? Colors.redAccent : normalColor;

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.grey.withOpacity(0.1),
            blurRadius: 15,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            icon,
            color: isFull ? Colors.redAccent : Colors.grey.shade400,
            size: 28,
          ),
          const SizedBox(height: 12),
          Stack(
            alignment: Alignment.center,
            children: [
              SizedBox(
                width: 85,
                height: 85,
                child: CircularProgressIndicator(
                  value: level / 100,
                  strokeWidth: 10,
                  backgroundColor: Colors.grey.shade100,
                  color: activeColor,
                  strokeCap: StrokeCap.round,
                ),
              ),
              Text(
                '$level%',
                style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w900,
                  color: isFull ? Colors.redAccent : Colors.black87,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            title,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.bold,
              letterSpacing: 0.5,
            ),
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
        title: const Text(
          'Dashboard',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        backgroundColor: Colors.green,
        foregroundColor: Colors.white,
        elevation: 0,
        actions: [
          IconButton(
            tooltip: 'Report Issue / Feedback',
            icon: const Icon(Icons.feedback_outlined),
            onPressed: _showFeedbackDialog,
          ),
          TextButton.icon(
            style: TextButton.styleFrom(foregroundColor: Colors.white),
            icon: const Icon(Icons.card_giftcard),
            label: const Text('Rewards'),
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (context) => RewardsScreen()),
            ),
          ),
          IconButton(icon: const Icon(Icons.logout), onPressed: _logout),
        ],
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
            decoration: const BoxDecoration(
              color: Colors.green,
              borderRadius: BorderRadius.only(
                bottomLeft: Radius.circular(30),
                bottomRight: Radius.circular(30),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Hello,',
                  style: TextStyle(color: Colors.white70, fontSize: 16),
                ),
                Text(
                  widget.userEmail.split('@')[0],
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 28,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Live sensor data for your smart bins.',
                  style: TextStyle(color: Colors.white, fontSize: 14),
                ),
              ],
            ),
          ),
          Expanded(
            child: StreamBuilder<DocumentSnapshot>(
              stream: FirebaseFirestore.instance
                  .collection('users')
                  .doc(_uid)
                  .snapshots(),
              builder: (context, userSnapshot) {
                if (userSnapshot.connectionState == ConnectionState.waiting) {
                  return const Center(
                    child: CircularProgressIndicator(color: Colors.green),
                  );
                }

                final userData =
                    userSnapshot.data?.data() as Map<String, dynamic>?;
                final String? assignedBinId = userData?['binId'] as String?;

                // If no bin is bound to this user yet, show the pairing prompt
                if (assignedBinId == null || assignedBinId.isEmpty) {
                  return _buildBinPairingCard();
                }

                // Otherwise, stream ONLY the bin assigned to this user
                return StreamBuilder<DocumentSnapshot>(
                  stream: FirebaseFirestore.instance
                      .collection('bins')
                      .doc(assignedBinId)
                      .snapshots(),
                  builder: (context, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting) {
                      return const Center(
                        child: CircularProgressIndicator(color: Colors.green),
                      );
                    }
                    if (!snapshot.hasData || !snapshot.data!.exists) {
                      return Center(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(
                              Icons.sensors_off,
                              size: 64,
                              color: Colors.grey.shade400,
                            ),
                            const SizedBox(height: 16),
                            Text(
                              'Waiting for hardware sync ($assignedBinId)...',
                              style: TextStyle(
                                fontSize: 18,
                                color: Colors.grey.shade600,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        ),
                      );
                    }

                    var binData =
                        snapshot.data!.data() as Map<String, dynamic>;
                    var fillLevels =
                        binData['fillLevels'] as Map<String, dynamic>? ?? {};

                    int dry = fillLevels['dry'] ?? 0;
                    int ewaste = fillLevels['ewaste'] ?? 0;
                    int metal = fillLevels['metal'] ?? 0;
                    int wet = fillLevels['wet'] ?? 0;

                    bool isAnyBinFull =
                        dry >= 80 || ewaste >= 80 || metal >= 80 || wet >= 80;

                    return Padding(
                      padding: const EdgeInsets.all(20.0),
                      child: Column(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 8,
                            ),
                            margin: const EdgeInsets.only(bottom: 14),
                            decoration: BoxDecoration(
                              color: Colors.green.withOpacity(0.1),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.link,
                                  size: 18,
                                  color: Colors.green,
                                ),
                                const SizedBox(width: 6),
                                Text(
                                  'Paired Device: $assignedBinId',
                                  style: const TextStyle(
                                    color: Colors.green,
                                    fontWeight: FontWeight.bold,
                                    fontSize: 13,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Expanded(
                            child: GridView.count(
                              crossAxisCount: 2,
                              mainAxisSpacing: 20,
                              crossAxisSpacing: 20,
                              childAspectRatio: 0.85,
                              children: [
                                _buildBinCard(
                                  'Dry Waste',
                                  dry,
                                  Colors.blue,
                                  Icons.local_drink,
                                ),
                                _buildBinCard(
                                  'E-Waste',
                                  ewaste,
                                  Colors.orange,
                                  Icons.description,
                                ),
                                _buildBinCard(
                                  'Metal',
                                  metal,
                                  Colors.blueGrey,
                                  Icons.settings,
                                ),
                                _buildBinCard(
                                  'Wet Waste',
                                  wet,
                                  Colors.green,
                                  Icons.eco,
                                ),
                              ],
                            ),
                          ),
                          AnimatedContainer(
                            duration: const Duration(milliseconds: 300),
                            width: double.infinity,
                            height: 65,
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(16),
                              boxShadow: isAnyBinFull
                                  ? [
                                      BoxShadow(
                                        color: Colors.green.withOpacity(0.4),
                                        blurRadius: 20,
                                        offset: const Offset(0, 8),
                                      ),
                                    ]
                                  : [],
                            ),
                            child: ElevatedButton.icon(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: isAnyBinFull
                                    ? Colors.green
                                    : Colors.white,
                                foregroundColor: isAnyBinFull
                                    ? Colors.white
                                    : Colors.grey.shade400,
                                elevation: 0,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(16),
                                  side: BorderSide(
                                    color: isAnyBinFull
                                        ? Colors.transparent
                                        : Colors.grey.shade300,
                                  ),
                                ),
                              ),
                              icon: _isRequestingPickup
                                  ? const SizedBox(
                                      width: 24,
                                      height: 24,
                                      child: CircularProgressIndicator(
                                        color: Colors.white,
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : const Icon(Icons.local_shipping, size: 28),
                              label: Text(
                                _isRequestingPickup
                                    ? 'Processing Request...'
                                    : 'Request Pickup & Claim Points',
                                style: const TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              onPressed: isAnyBinFull && !_isRequestingPickup
                                  ? () => _requestPickup(assignedBinId)
                                  : null,
                            ),
                          ),
                          const SizedBox(height: 10),
                        ],
                      ),
                    );
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}