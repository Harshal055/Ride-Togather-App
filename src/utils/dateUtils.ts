export const parseFirebaseDate = (date: any): Date => {
    if (!date) return new Date();

    // If it's a Firebase Timestamp
    if (date.seconds && typeof date.seconds === 'number') {
        return new Date(date.seconds * 1000);
    }

    // If it's already a Date object
    if (date instanceof Date) {
        return date;
    }

    // If it's a string (ISO)
    if (typeof date === 'string') {
        return new Date(date);
    }

    return new Date();
};
