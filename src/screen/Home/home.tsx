import React, { useEffect } from "react";
import { View, Text, StyleSheet } from "react-native";
import HomeScreenComponent from "../../components/HomeComponent/homeComponent";

const HomeScreen = () => {
    //logic 
    //state veriable
    //api call
    //reverse state 
    const [count, setCount] = React.useState(0);
    useEffect(() => {
        console.log("Count has changed: ", count);
    }, [count]);

    return (
        <HomeScreenComponent 
            count={count} 
            setCount={setCount} 
        />
    );
};

export default HomeScreen;