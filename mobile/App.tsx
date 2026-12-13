import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { PartyScreen } from './src/screens/PartyScreen';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { InviteRewardsScreen } from './src/screens/InviteRewardsScreen';
import { MessagesScreen } from './src/screens/MessagesScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { RoomScreen } from './src/screens/RoomScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { RankingsScreen } from './src/screens/RankingsScreen';
import { AdminScreen } from './src/screens/AdminScreen';
import { COLORS, GRADIENTS } from './src/theme/tokens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: COLORS.emeraldDeep,
        tabBarInactiveTintColor: '#5a4319',
        tabBarLabelStyle: styles.tabLabel,
      }}
    >
      <Tab.Screen
        name="Party"
        component={PartyScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 22 : 19 }}>🕌</Text>
          ),
        }}
      />
      <Tab.Screen
        name="Discover"
        component={DiscoverScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 22 : 19 }}>🪔</Text>
          ),
        }}
      />
      <Tab.Screen
        name="Rewards"
        component={InviteRewardsScreen}
        options={{
          tabBarLabel: () => null,
          tabBarIcon: ({ focused }) => (
            <LinearGradient
              colors={focused ? GRADIENTS.emeraldButton : GRADIENTS.goldCard}
              style={styles.centerMedallion}
            >
              <Text style={[styles.centerDollar, focused && { color: COLORS.goldLight }]}>
                $
              </Text>
            </LinearGradient>
          ),
        }}
      />
      <Tab.Screen
        name="Message"
        component={MessagesScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 22 : 19 }}>✉️</Text>
          ),
        }}
      />
      <Tab.Screen
        name="My"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 22 : 19 }}>🌙</Text>
          ),
        }}
      />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <LinearGradient colors={GRADIENTS.emeraldBg} style={styles.loader}>
        <ActivityIndicator size="large" color={COLORS.goldPrimary} />
        <Text style={styles.loaderText}>Loading AuraParty...</Text>
      </LinearGradient>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!user ? (
        <Stack.Screen name="Auth" component={AuthScreen} />
      ) : (
        <>
          <Stack.Screen name="MainTabs" component={MainTabs} />
          <Stack.Screen name="Room" component={RoomScreen} />
          <Stack.Screen name="Wallet" component={WalletScreen} />
          <Stack.Screen name="Rankings" component={RankingsScreen} />
          {user.role === 'admin' || user.role === 'super_admin' ? (
            <Stack.Screen name="Admin" component={AdminScreen} />
          ) : null}
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer>
          <StatusBar style="dark" />
          <RootNavigator />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loaderText: { color: COLORS.goldLight, marginTop: 10, fontWeight: '700' },
  tabBar: {
    backgroundColor: '#f3cb63',
    borderTopWidth: 1.5,
    borderTopColor: COLORS.goldDark,
    height: 64,
    paddingBottom: 6,
    paddingTop: 4,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '800',
  },
  centerMedallion: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#fff7d6',
    marginBottom: 10,
  },
  centerDollar: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.textDark,
  },
});
