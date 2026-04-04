import AsyncStorage from '@react-native-async-storage/async-storage';

const DRAFTS_KEY = 'RIDE_DRAFTS';

export interface RideDraft {
    id: string;
    name: string;
    vehicleType: 'CAR' | 'MOTO' | 'BIKE' | 'TRANSIT';
    destination?: any;
    selectedFriends: string[];
    createdAt: number;
}

export const saveDraft = async (draft: Omit<RideDraft, 'id' | 'createdAt'> & { id?: string }) => {
    try {
        const existingJSON = await AsyncStorage.getItem(DRAFTS_KEY);
        let drafts: RideDraft[] = existingJSON ? JSON.parse(existingJSON) : [];

        const now = Date.now();

        if (draft.id) {
            // Update existing
            const index = drafts.findIndex(d => d.id === draft.id);
            if (index !== -1) {
                drafts[index] = { ...drafts[index], ...draft, createdAt: now } as RideDraft;
            } else {
                // ID provided but not found? Treat as new or error. Treat as new.
                const newDraft: RideDraft = {
                    ...draft,
                    id: draft.id,
                    createdAt: now
                };
                drafts.unshift(newDraft);
            }
        } else {
            // Create new
            const newDraft: RideDraft = {
                ...draft,
                id: Math.random().toString(36).substring(7),
                createdAt: now
            };
            drafts.unshift(newDraft); // Add to top
        }

        console.log("Saving draft to storage:", drafts);
        await AsyncStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
        console.log("Draft saved successfully.");
        return true;
    } catch (error) {
        console.error("Failed to save draft:", error);
        return false;
    }
};

export const getDrafts = async (): Promise<RideDraft[]> => {
    try {
        const json = await AsyncStorage.getItem(DRAFTS_KEY);
        console.log("Retrieved drafts from storage:", json);
        return json ? JSON.parse(json) : [];
    } catch (error) {
        console.error("Failed to get drafts:", error);
        return [];
    }
};

export const deleteDraft = async (id: string) => {
    try {
        const existingJSON = await AsyncStorage.getItem(DRAFTS_KEY);
        if (!existingJSON) return;

        let drafts: RideDraft[] = JSON.parse(existingJSON);
        drafts = drafts.filter(d => d.id !== id);

        await AsyncStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
    } catch (error) {
        console.error("Failed to delete draft", error);
        throw error;
    }
};
