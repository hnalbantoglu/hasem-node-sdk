/*
 Copyright (c) 2025 Hasem Security. All rights reserved.

 Lightweight HTTP helper around axios used by the middleware to call
 Hasem backend endpoints. It also sanitizes Express request objects
 before sending to avoid leaking large or circular structures.
*/
const axios = require("axios");

/**
 * Simple request helper wrapping axios with SDK-specific headers.
 */
class hasemreq{
    /**
     * @param {string} apikey - Hasem API key
     * @param {object} [options]
     * @param {string} [options.baseuri] - Override base API URI
     * @param {object} [options.optional_headers] - Additional headers to send
     */
    constructor(apikey,options={}) {
        this.apikey = apikey;
        this.options = options;
        this.optional_headers = {}
        if (options !={} || options != []) {
            if (options.baseuri) {
                this.baseuri = options.baseuri;
            }else if (options.optional_headers) {
                this.optional_headers = options.optional_headers;
            }
        }
        // Default API base
        this.baseuri = "https://hasem.vulny.org/api/v1/";
    }

    /**
     * Extract a safe, serializable subset of an Express request object.
     * @param {import('express').Request} req
     * @returns {object}
     */
    extractRequestData(req) {
    const safe = {};
    safe.method = req.method;
    safe.url = req.url;
    safe.httpVersion = req.httpVersion;
    safe.headers = req.headers || {};
    safe.body = req.body || null;
    if (req.rawHeaders) safe.rawHeaders = [...req.rawHeaders];
    if (req.query) safe.query = { ...req.query };
    if (req.params) safe.params = { ...req.params };
    safe.ip = req.ip || req.connection?.remoteAddress;
    safe.ips = req.ips || [];
    if (req.socket) {
        safe.socket = {
            remoteAddress: req.socket.remoteAddress,
            remotePort: req.socket.remotePort,
            localAddress: req.socket.localAddress,
            localPort: req.socket.localPort,
            encrypted: req.socket.encrypted || false
        };
    }
    if (req.route) {
        safe.route = {
            path: req.route.path,
            methods: req.route.methods
        };
    }
    safe.host = req.headers?.host || null;
    safe.protocol = req.protocol || (req.socket?.encrypted ? "https" : "http");
    safe.timestamp = Math.floor(Date.now() / 1000);

    return safe;
}

    /**
     * Perform an HTTP request to Hasem API with the appropriate headers.
     * @param {string} endpoint - Endpoint path, relative to baseuri
     * @param {"GET"|"POST"|"PUT"|"DELETE"|"PATCH"} [method="GET"]
     * @param {any} [data]
     * @returns {Promise<any>}
     */
    async makerequest(endpoint,method="GET",data=null){
        // we don't use switch case for faster performance yk
        if (method == "GET") {
            try{
                
                const response = await axios.get(this.baseuri + endpoint, {
                    "headers":{
                        "x-hasem-apikey": this.apikey,
                        "User-Agent": "Hasem-SDK-NodeJS",
                        ...this.optional_headers
                        
                    }
                })
                return response.data;
            }catch(error) {
                throw new Error("Request failed: " + error.message);
            }
        }else if (method == "POST") {
            try{
                if (typeof data.req !== "undefined") {
                    data.req = this.extractRequestData(data.req);
                }
                delete data.res
                const response = await axios.post(this.baseuri + endpoint,JSON.stringify(data), {
                    "headers":{
                        "x-hasem-apikey": this.apikey,
                        "User-Agent": "Hasem-SDK-NodeJS",
                        ...this.optional_headers
                        
                    }
                })
                return response.data;
            }catch(error) {
                throw new Error("Request failed: " + error.message);
            }
        }else if (method == "PUT") {
            try{
                
                const response = await axios.put(this.baseuri + endpoint,data, {
                    "headers":{
                        "x-hasem-apikey": this.apikey,
                        "User-Agent": "Hasem-SDK-NodeJS",
                        ...this.optional_headers
                        
                    }
                })
                return response.data;
            }catch(error) {
                throw new Error("Request failed: " + error.message);
            }
        }else if (method == "DELETE") {
            try{
                
                const response = await axios.delete(this.baseuri + endpoint, {
                    "headers":{
                        "x-hasem-apikey": this.apikey,
                        "User-Agent": "Hasem-SDK-NodeJS",
                        ...this.optional_headers
                        
                    }
                })
                return response.data;
            }catch(error) {
                throw new Error("Request failed: " + error.message);
            }   
        }else if (method == "PATCH") {
            try{
                
                const response = await axios.patch(this.baseuri + endpoint,data, {
                    "headers":{
                        "x-hasem-apikey": this.apikey,
                        "User-Agent": "Hasem-SDK-NodeJS",
                        ...this.optional_headers
                        
                    }
                })
                return response.data;
            }catch(error) {
                throw new Error("Request failed: " + error.message);
            }
        }
    }
}


module.exports = hasemreq;