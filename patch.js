const fs = require('fs');
const file = 'src/screen/Home.tsx';
let content = fs.readFileSync(file, 'utf8');
const start = content.indexOf('{/* Navigation Top Bar */}');
const end = content.indexOf('{/* Schedule Modal */}');

if (start > -1 && end > -1) {
    const newUi = `
                {/* --- GOOGLE MAPS REDESIGN UI --- */}

                {/* Top Overlay Row (Weather, Turn Banner, Riders) */}
                <View style={{ position: 'absolute', top: Math.max(10, insets.top), left: 16, right: 16, zIndex: 100 }} pointerEvents="box-none">
                    {rideStatus === 'IN_PROGRESS' && destination && destination.steps && (
                        <TurnBanner 
                            currentStep={destination.steps[currentStepIndex]} 
                            nextStep={destination.steps[currentStepIndex + 1]} 
                            distanceToTurn={
                                destination.steps[currentStepIndex] ? getDistance(location?.coords.latitude || 0, location?.coords.longitude || 0, destination.steps[currentStepIndex].end_location.lat, destination.steps[currentStepIndex].end_location.lng) : 0
                            } 
                        />
                    )}

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: rideStatus === 'IN_PROGRESS' ? 16 : 0 }} pointerEvents="box-none">
                        <WeatherPill />
                        <RidersPill count={participantCount} />
                    </View>
                </View>

                {/* Right Action Stack */}
                {rideStatus === 'IN_PROGRESS' && (
                    <View style={{ position: 'absolute', right: 16, top: '40%', zIndex: 90 }} pointerEvents="box-none">
                        <RightActionStack 
                            onSOS={() => navigation.navigate('SOS', { rideCode, rideId, location: location?.coords })}
                            onChat={() => navigation.navigate('RideChat', { rideCode, rideId })}
                            onHazard={() => setShowReportMenu(true)}
                            onRecenter={handleRecenter}
                            showRecenter={!followingUser}
                        />
                    </View>
                )}

                {/* Bottom Overlay Row (Speedometer, Floating Nav Bar) */}
                {rideStatus === 'IN_PROGRESS' && (
                    <View style={{ position: 'absolute', bottom: floatingBottomClearance, left: 16, right: 16, zIndex: 100 }} pointerEvents="box-none">
                        <View style={{ marginBottom: 16, alignSelf: 'flex-start' }} pointerEvents="box-none">
                            <SpeedPill currentSpeed={speed} speedLimit={60} />
                        </View>
                        <FloatingNavBottomBar 
                            etaMs={Date.now() + (Math.max(0, (destination?.duration || 0) - rideDuration) * 1000)}
                            timeLeftSec={Math.max(0, (destination?.duration || 0) - rideDuration)}
                            distanceLeftMeters={distanceLeft || 0}
                            onExit={handleLeaveRide}
                        />
                    </View>
                )}

                {/* Host Control: Start Ride */}
                {isHost && rideCode && rideStatus === 'WAITING' && (
                    <Animated.View style={[styles.hostActionRow, { bottom: Math.max(30, insets.bottom + 20), transform: [{ scale: pulseAnim }], zIndex: 100 }]} pointerEvents="box-none">
                        <TouchableOpacity
                            style={[styles.startBtn, styles.startBtnCompact, { flex: 1, backgroundColor: scheduledTime ? colors.surfaceVariant : colors.primary }]}
                            onPress={handleStartRide}
                            disabled={startingRide}
                        >
                            <Text style={[styles.startBtnText, { color: scheduledTime ? colors.text : colors.background, fontSize: 16 }]}>
                                {startingRide ? 'STARTING...' : (scheduledTime ? 'START NOW' : 'START RIDE')}
                            </Text>
                            {scheduledTime && (
                                <Text style={styles.startSubText}>
                                    Scheduled: {scheduledTime}
                                </Text>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.addStopBtn, styles.limeRoundBtn]}
                            onPress={handleAddStop}
                        >
                            <Text style={styles.actionMiniText}>STOP</Text>
                        </TouchableOpacity>
                    </Animated.View>
                )}

                {/* Non-Host Waiting View */}
                {!isHost && rideCode && rideStatus === 'WAITING' && (
                    <View style={[styles.waitingBox, { bottom: Math.max(30, insets.bottom + 20), zIndex: 100 }]} pointerEvents="box-none">
                        <Text style={styles.waitingTitle}>Waiting for host to start...</Text>
                        <Text style={styles.waitingSubtitle}>The host will start the ride soon</Text>
                    </View>
                )}

                `;
    content = content.substring(0, start) + newUi + content.substring(end);
    fs.writeFileSync(file, content, 'utf8');
    console.log('Replaced successfully');
} else {
    console.log('Tags not found');
}
