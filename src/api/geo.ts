import axios from "axios";
import { api } from "./client";

async function success(position: GeolocationPosition) {
    const lat = position.coords.latitude;
    const lon = position.coords.longitude;

    try{
        await api.post("/geo/location/coords", {
            "latitude": lat,
            "longitude": lon
        })
    }catch (e: any){
        console.error('Error fetching location:', error);
    }
}

async function getCity(){
    try {
        const response = await axios.get('https://ipapi.co/json');
        const data: { city: string; country: string } = response.data;
        return {
            city: data.city,
            country: data.country,
        };
    } catch (error: any) {
        console.error('Error fetching location:', error);
        return null;
    }
}

function error(error: GeolocationPositionError) {
    switch(error.code) {
        case error.PERMISSION_DENIED:
            //"User denied the request for Geolocation."
            getCity()
            break;
        case error.POSITION_UNAVAILABLE:
            //"Location information is unavailable."
            getCity()
            break;
        case error.TIMEOUT:
            //"The request to get user location timed out."
            getLocation();
            break;
        default:
            //"An unknown error occurred."
            getLocation();
            break;
    }
}

function getLocation() {
    if (navigator.geolocation) {
        navigator.geolocation.watchPosition(success, error);
    } else { 
        //"Geolocation is not supported by this browser.";
        getCity();
    }
}

export default async function fetchGeo(){
    try {
        const res = await api.get("/geo/location/fetch");
        if (res.status == 200) return true
    }catch (e: any){
        getLocation()        
    }
}