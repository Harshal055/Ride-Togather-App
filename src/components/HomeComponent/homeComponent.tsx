import {Button, Text, View} from 'react-native';
import styles from './style';

interface Props {
    count: number;
    setCount: (count: number) => void;
}

const HomeScreenComponent = ({count, setCount}: Props) => {
    return (
        <View style={styles.container}>
            <Text style={styles.text}>Count: {count}</Text>
            <Button title="Increment" onPress={() => setCount(count + 1)} />
        </View>
    );
}
export default HomeScreenComponent;