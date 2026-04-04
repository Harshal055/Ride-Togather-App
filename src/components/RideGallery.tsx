import React, { memo, useState } from 'react';
import { View, Text, Image, ScrollView, StyleSheet, Pressable, Modal, Dimensions } from 'react-native';
import { X } from 'lucide-react-native';
import { RidePhoto } from '../services/PhotoService';
import { useTheme } from '../context/ThemeContext';

interface Props {
    photos: RidePhoto[];
}

const { width, height } = Dimensions.get('window');

function RideGalleryComponent({ photos }: Props) {
    const { colors } = useTheme();
    const [selectedPhoto, setSelectedPhoto] = useState<RidePhoto | null>(null);

    if (!photos || photos.length === 0) return null;

    return (
        <View style={styles.container}>
            <Text style={[styles.title, { color: colors.text }]}>RIDE MEMORIES</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll}>
                {photos.map(photo => (
                    <Pressable key={photo.id} onPress={() => setSelectedPhoto(photo)}>
                        <Image source={{ uri: photo.url }} style={styles.thumbnail} />
                    </Pressable>
                ))}
            </ScrollView>

            <Modal visible={!!selectedPhoto} transparent animationType="fade">
                <View style={[styles.modalUser, { backgroundColor: 'rgba(0,0,0,0.9)' }]}>
                    <Pressable style={styles.closeBtn} onPress={() => setSelectedPhoto(null)}>
                        <X color="#FFF" size={30} />
                    </Pressable>
                    {selectedPhoto && (
                        <Image
                            source={{ uri: selectedPhoto.url }}
                            style={styles.fullImage}
                            resizeMode="contain"
                        />
                    )}
                </View>
            </Modal>
        </View>
    );
}

export default memo(RideGalleryComponent, (prev, next) => prev.photos === next.photos);

const styles = StyleSheet.create({
    container: {
        marginTop: 20,
        marginBottom: 10,
    },
    title: {
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 12,
        marginLeft: 4,
        letterSpacing: 1
    },
    scroll: {
        paddingLeft: 4
    },
    thumbnail: {
        width: 100,
        height: 140,
        borderRadius: 12,
        marginRight: 12,
        backgroundColor: '#333'
    },
    modalUser: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    closeBtn: {
        position: 'absolute',
        top: 50,
        right: 20,
        zIndex: 10,
        padding: 10
    },
    fullImage: {
        width: width,
        height: height * 0.8
    }
});
