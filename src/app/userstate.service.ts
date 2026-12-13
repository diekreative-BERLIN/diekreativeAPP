import { TranslateService } from '@ngx-translate/core';
import { Injectable } from '@angular/core';
import { Platform } from '@ionic/angular';
import { ChurchapiService } from './connectors/churchapi.service';
import { CampusService } from './campus.service';

import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
//timezone
// import * as moment from 'moment-timezone';
import { BehaviorSubject } from 'rxjs';
import { Network } from '@capacitor/network';
import { debugLog } from './debug';

const MEDIA_FOLDER_NAME = 'temp_files';

@Injectable({
  providedIn: 'root'
})
export class UserstateService {
  //use of moment.js library
  // momentjs: any = moment;

  loggedin = false;
  personid = 0;
  isGebetLeiter = false;
  hasTuerOeffner = false;
  hasTuerOeffnerHN = false;
  isMinistryTeam = false;
  logintoken = "";
  fullusername = "";
  shortusername = "";
  explicitusername = "";
//  loginstring = "";
  AppPageMedienInit = false;  
  isOnline = false;

  /**
   * Für Pull-to-Refresh: ist die App offline, bleibt der Refresher kurz mit der
   * Offline-Meldung stehen und wird dann geschlossen. Gibt true zurück, wenn offline
   * (dann soll die Seite nichts laden).
   */
  public async refreshOfflineAbbrechen(event): Promise<boolean> {
    if (this.isOnline) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
    event?.target?.complete();
    return true;
  }
  //SermonLocalFiles = [];
  SermonLocalFiles: Array<{title: string, pubDate: Date, basedate: string, description: string, url: string, skript: string, youtube: string, savedlocal: Date}> = [];
  public cleanupDays = 14;
  lastCronCheck = new Date("01/01/2000");
  //new Date(new Date().getTime() - (60*60*24*1000));
  //Date.now();

  private homescreen_default = [
    { id: 'Mediathek',     val: 'Mediathek',     isChecked: true, permissionID: 0 },
    { id: 'Termine',       val: 'Termine',       isChecked: true, permissionID: 0 },
    { id: 'Tagundnacht',   val: 'Tagundnacht',   isChecked: true, permissionID: 0 },
    { id: 'Gottesdienste', val: 'Gottesdienste', isChecked: true, permissionID: 0 },
    { id: 'LifeGroups',    val: 'LifeGroups',    isChecked: true, permissionID: 0 },
    { id: 'Ueberuns',      val: 'Über uns',      isChecked: true, permissionID: 0 },
    { id: 'Geben',         val: 'Geben',         isChecked: true, permissionID: 0 },
    { id: 'Erlebt',        val: 'Erlebt',        isChecked: true, permissionID: 0 },
    { id: 'Kursplattform', val: 'Kursplattform', isChecked: true, permissionID: 0 },
    { id: 'Ministryteam',  val: 'Ministryteam',  isChecked: true, permissionID: 1 }
  ];
  //{ id: 'Akademie',      val: 'Akademie',      isChecked: true },
  //{ id: 'Audienz',       val: 'Audienz',       isChecked: true }

  public homescreen = new BehaviorSubject([]);

  constructor(
    private churchtools:ChurchapiService,
    private platform :Platform,
    private campusService: CampusService,
    private translate: TranslateService,
  ) {
    this.SermonLocalFiles = [];
    //this.homescreen.next(JSON.parse(JSON.stringify(this.homescreen_default)));
    this.homescreen.next(this.homescreen_default);

    platform.ready().then(async () => {
      //User auslesen
      await Preferences.get({key: 'usertoken'}).then((result)=>{
        debugLog("in platformReady -> get usetoken user aus preferences db:");
        debugLog(result);
        // Fehlt der Eintrag, darf das Lesen nicht abbrechen (sonst wird currentUser nie geladen).
        let usetoken = null;
        try { usetoken = JSON.parse(result.value); } catch (e) { usetoken = null; }
        this.logintoken = usetoken?.logintoken || "";
      })
      await Preferences.get({key: 'currentUser'}).then((result)=>{
        debugLog("in platformReady -> get current user aus preferences db:");
        debugLog(result);

        const user = JSON.parse(result.value);
        if(user){
          debugLog('now in detail user data after being parsed:');
          debugLog(user);
        this.personid = user.personid;
        //this.logintoken = user.logintoken;
        this.fullusername = user.fullusername;
        this.shortusername = user.shortusername;
        this.explicitusername = user.explicitusername;
        this.loggedin = true;
        this.isGebetLeiter = user.isGebetLeiter;
        this.hasTuerOeffner = user.hasTuerOeffner;
        this.hasTuerOeffnerHN = user.hasTuerOeffnerHN;
        this.isMinistryTeam = user.isMinistryTeam;
        if (this.isOnline) {
          this.churchtools.loginWithToken(this.personid, this.logintoken).then(async (res)=>{
            debugLog("Login With token: of person "+this.personid+" res status: "+res?.status);
            if(res.status == 200){
              await this.userLoginSuccessful(this.personid);
              // Ohne Logintoken funktioniert der Türöffner nicht -> ggf. nachladen
              await this.stelleLoginTokenSicher();
            } else if (res.status == 401 || res.status == 403) {
              // ChurchTools lehnt das Token ausdrücklich ab -> wirklich ausloggen
              debugLog("---> User loged out A (Token abgelehnt, Status " + res.status + ")");
              await this.loginVerwerfen('1');
            } else {
              // z. B. 503 Wartung, 502, 500: ChurchTools ist gerade nicht erreichbar
              await this.loginBeiStoerungBehalten('1', 'Status ' + res?.status);
            }
          }).catch(async (err)=>{
            // Netzwerkfehler / Timeout
            await this.loginBeiStoerungBehalten('2', JSON.stringify(err));
          })
          }
        }

        /*this.churchtools.getPersonViaToken(this.personid, this.logintoken).then((res)=>{
          debugLog("Persondata with Token:"+JSON.stringify(res));
        }).catch((err)=>{
          debugLog("Error on getPerson with Token "+  JSON.stringify(err));
          this.nativeStorage.remove('currentUser');
          this.loggedin = false;
          this.personid = 0;
          this.hasTuerOeffner = false;
          this.isMinistryTeam = false;
          this.logintoken = "";
          this.fullusername = "";
          this.shortusername = "";
        })*/
      })

      //Settings auslesen
      await Preferences.get({key:'settings'})
        .then(
          result => {
            if(result.value == null) {
              debugLog('settings nicht in item Storage vorhanden!');
              return;
            }
            const res = JSON.parse(result.value);
            debugLog('habe aus native storage settings gelesen:');
            debugLog(JSON.stringify(res.settings));
            this.homescreen.next(this.mergeWithDefaultHomescreen(res.settings));
          }
        )
      });

  }

  /**
   * Ist ChurchTools (z. B. wegen Wartung) nicht erreichbar, bleibt ein bestehender Login
   * so lange gültig, bis die letzte erfolgreiche Prüfung länger als 12 Stunden her ist.
   * So steht niemand wegen einer Wartung vor verschlossener Tür.
   */
  private static readonly LOGIN_KULANZ_MS = 12 * 60 * 60 * 1000;
  private static readonly KEY_VERIFIED_AT = 'loginVerifiedAt';

  private async merkeLoginGeprueft() {
    await Preferences.set({key: UserstateService.KEY_VERIFIED_AT, value: String(Date.now())});
  }

  private async loginBeiStoerungBehalten(fehlerNr: string, grund: string) {
    const result = await Preferences.get({key: UserstateService.KEY_VERIFIED_AT});
    let geprueftAm = parseInt(result.value ?? '', 10);
    if (isNaN(geprueftAm)) {
      // Ältere App-Version ohne Zeitstempel: Kulanzzeit beginnt jetzt
      geprueftAm = Date.now();
      await this.merkeLoginGeprueft();
    }
    const alter = Date.now() - geprueftAm;
    if (alter < UserstateService.LOGIN_KULANZ_MS) {
      debugLog("Login-Prüfung nicht möglich (" + grund + "), Login bleibt aktiv. Letzte Prüfung vor "
        + Math.round(alter / 60000) + " Min.");
      return;
    }
    debugLog("---> User loged out (Login-Prüfung seit über 12h nicht möglich: " + grund + ")");
    await this.loginVerwerfen(fehlerNr);
  }

  private async loginVerwerfen(fehlerNr: string) {
    await Preferences.remove({key: 'currentUser'});
    await Preferences.remove({key: UserstateService.KEY_VERIFIED_AT});
    this.loggedin = false;
    this.personid = 0;
    this.isGebetLeiter = false;
    this.hasTuerOeffner = false;
    this.hasTuerOeffnerHN = false;
    this.isMinistryTeam = false;
    this.logintoken = "";
    this.fullusername = "";
    this.shortusername = "";
    this.explicitusername = "";
    alert(this.translate.instant('USER.LOGGED_OUT', { nr: fehlerNr }));
  }

  /** Liest den Token aus einer Antwort der Form {"data": "<token>"} (Objekt oder JSON-Text). */
  private extractLoginToken(res: any): string {
    if (!res || res.status < 200 || res.status >= 300) {
      return "";
    }
    let body = res.data;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) { return ""; }
    }
    const token = body?.data;
    return (typeof token === 'string' && token.length > 0) ? token : "";
  }

  /**
   * Stellt sicher, dass ein Logintoken vorhanden ist (wird z. B. vom Türöffner gebraucht).
   * Fehlt er, wird er über die ChurchTools-Sitzung der App nachgeladen und gespeichert.
   * @returns true, wenn danach ein Token vorhanden ist
   */
  public async stelleLoginTokenSicher(): Promise<boolean> {
    if (this.logintoken) { return true; }
    if (!this.loggedin || !this.personid) { return false; }
    try {
      const token = this.extractLoginToken(await this.churchtools.getLoginTokenViaSession(this.personid));
      if (token) {
        this.logintoken = token;
        await Preferences.set({key: 'usertoken', value: JSON.stringify({logintoken: token})});
        debugLog("logintoken nachgeladen");
        return true;
      }
    } catch (e) {
      debugLog("logintoken: Nachladen fehlgeschlagen", e);
    }
    return false;
  }

  public async userLoginSuccessful(personid,username?,password?){
    if (personid === undefined) {
      debugLog('in userLoginSuccessful ist personid undefined. Exit')
      this.loggedin = false;
      this.personid = 0;
      this.isGebetLeiter = false;
      this.hasTuerOeffner = false;
      this.hasTuerOeffnerHN = false;
      this.isMinistryTeam = false;
      this.logintoken = "";
      return;
    }
    this.personid = personid;
    this.loggedin = true;
    // Wird nur nach erfolgreicher Anmeldung bzw. Token-Prüfung aufgerufen
    await this.merkeLoginGeprueft();
    debugLog(">person id: "+personid)
    this.churchtools.getGroupsForLoggedInPerson(personid).then( (res)=>{

      debugLog('!machte ein getGroupsForLoggedInPerson auf eigene API! mit personid '+personid );
      debugLog(res);

      this.churchtools.getPersonData(personid).then(async (res2)=>{

        debugLog('machte ein getPersonData auf eigene API! mit personid '+personid );
        debugLog(res2);

        this.fullusername = res2.data.data.firstName + " " + res2.data.data.lastName;
        //23.01.2021 - get new db field praycal_name
        var tmp = res2.data.data.praycal_name;
        if (tmp) {
          debugLog("pracal_name="+tmp);
          this.explicitusername = tmp;
        }
        var lastname=res2.data.data.lastName;
        this.shortusername = res2.data.data.firstName + " " +lastname.substr(0,1)+"."  
        debugLog("shortname="+this.shortusername);

        // Standort (Campus): Bei einem echten Login (mit Benutzername/Passwort) den Standort
        // der Person vorauswählen. Beim automatischen Login mit Token beim App-Start bleibt
        // die Auswahl aus den Einstellungen erhalten.
        if (username !== undefined && password !== undefined) {
          let campusId = res2.data.data.campusId;
          if (!('campusId' in res2.data.data)) {
            campusId = await this.campusService.ladeCampusIdDerPerson(personid, this.logintoken);
          }
          debugLog('Standort (campusId) der Person: ' + campusId);
          this.campusService.uebernehmeCampusDerPerson(campusId);
        }
        //logintoken MUSS in currentUser gespeichert werden. Wenn er noch nicht bekannt ist, dann später ergänzen!!

        await Preferences.set({key: 'currentUser', value: JSON.stringify({personid: this.personid, fullusername: this.fullusername, 
          isGebetLeiter:this.isGebetLeiter,
          hasTuerOeffner:this.hasTuerOeffner,
          hasTuerOeffnerHN:this.hasTuerOeffnerHN,
          isMinistryTeam:this.isMinistryTeam, shortusername:this.shortusername, explicitusername:this.explicitusername})})
        .then(
          () => debugLog('Stored item currentUser(a)!'),
          error => console.error('Error storing item', error)
        );
        
    })

    
    var hasZugang = false;
    var isMinistryTeam = false;

    // Rechte frisch aus den Gruppen ermitteln, damit auch entzogene Rechte übernommen werden.
    // Bei Fehlerstatus (z. B. 503) oder unlesbarer Antwort bleiben die bisherigen Rechte erhalten.
    const gruppen = (res?.status >= 200 && res?.status < 300 && Array.isArray(res?.data?.data)) ? res.data.data : null;
    if (gruppen) {
      this.hasTuerOeffner = false;
      this.hasTuerOeffnerHN = false;
      this.isGebetLeiter = false;
      this.isMinistryTeam = false;
    } else {
      debugLog("Gruppenliste nicht lesbar, behalte bisherige Rechte");
    }
    (gruppen || []).forEach((element)=>{
      //9=Zugang Gebetshaus
      //1135=Zugang Bauwagen Gebet Hohen Neuendorf
      //42=tagundnacht Gebetsleiter
      //52=Ministry Team

      if( "9" == element?.group?.domainIdentifier ) { //9=Merkmal: Zugang Gebetsraum
        this.hasTuerOeffner = true;
      }
      if( "1135" == element?.group?.domainIdentifier ) { //1135=Zugang Bauwagen Gebet Hohen Neuendorf
        this.hasTuerOeffnerHN = true;
      }
      if( "42" == element?.group?.domainIdentifier ) { //42=tagundnacht Gebetsleiter
        this.isGebetLeiter = true;
      }
      if( "52" == element?.group?.domainIdentifier ) { //52=Ministry Team
        this.isMinistryTeam = true;
      }
      /*
      if( "9" == element?.group.domainIdentifier ) { //9=Merkmal: Zugang Gebetsraum
        debugLog("has Zugang");
        hasZugang = true;
        await Preferences.set({key: 'currentUser', value: JSON.stringify({personid: this.personid, logintoken: this.logintoken, fullusername: this.fullusername, hasTuerOeffner:this.hasTuerOeffner, isMinistryTeam:this.isMinistryTeam, shortusername:this.shortusername, explicitusername:this.explicitusername})})
        .then(
          () => debugLog('Stored item currentUser(b)!'),
          error => console.error('Error storing item', error)
        );
      }
      if( "52" == element?.group.domainIdentifier ) { //52=Merkmal: Ministry Team
        debugLog('is in Ministry Team');
        isMinistryTeam = true;
        await Preferences.set({key: 'currentUser', value: JSON.stringify({personid: this.personid, logintoken: this.logintoken, fullusername: this.fullusername, hasTuerOeffner:this.hasTuerOeffner, isMinistryTeam:this.isMinistryTeam, shortusername:this.shortusername, explicitusername:this.explicitusername})})
        .then(
          () => debugLog('Stored item currentUser(b)!'),
          error => console.error('Error storing item', error)
        );
      }
      */
    })
    
    /*
    if(hasZugang){
      this.hasTuerOeffner = true;
    } else {
      this.hasTuerOeffner = false;
    }
    if(isMinistryTeam){
      this.isMinistryTeam = true;
    } else {
      this.isMinistryTeam = false;
    }
    */
    
    if ((personid !== undefined) && (username !== undefined) && (password !== undefined)) {
      this.churchtools.getLoginToken(personid,username,password).then(async (res)=>{
        let token = this.extractLoginToken(res);
        if (!token) {
          // Die eigene API meldet sich nur mit Benutzername/Passwort bei ChurchTools an
          // und liefert z. B. bei aktiver 2-Faktor-Anmeldung keinen Token (trotz Status 200).
          // Dann den Token direkt über die ChurchTools-Sitzung der App holen.
          debugLog("logintoken: eigene API ohne Token (Status " + res?.status + "), versuche ChurchTools-Sitzung");
          try {
            token = this.extractLoginToken(await this.churchtools.getLoginTokenViaSession(personid));
          } catch (e) {
            debugLog("logintoken: Abruf über ChurchTools-Sitzung fehlgeschlagen", e);
          }
        }
        debugLog("logintoken vorhanden: " + !!token);
        this.logintoken = token || "";
        await Preferences.set({key: 'usertoken', value: JSON.stringify({logintoken: this.logintoken})})
        .then(
          () => debugLog('Stored item usertoken(c)!'),
          error => console.error('Error storing item', error)
        );
      }).catch((err)=>{
        debugLog("error on retrieving logintoken");
        this.loggedin = false;
        this.personid = 0;
        this.isGebetLeiter = false;
        this.hasTuerOeffner = false;
        this.hasTuerOeffnerHN = false;
        this.isMinistryTeam = false;
        this.logintoken = "";
              alert(this.translate.instant('USER.LOGGED_OUT', { nr: '3' }));
      });
    }

    //Update Preferences set hier
    Preferences.set({key: 'currentUser', value: JSON.stringify({personid: this.personid, fullusername: this.fullusername, 
      isGebetLeiter:this.isGebetLeiter,
      hasTuerOeffner:this.hasTuerOeffner,
      hasTuerOeffnerHN:this.hasTuerOeffnerHN,
      isMinistryTeam:this.isMinistryTeam, shortusername:this.shortusername, explicitusername:this.explicitusername})})
    .then(
      () => debugLog(
        'Stored item currentUser(d)! (GebLeit:'+this.isGebetLeiter+
        ' TuerSB7 '+this.hasTuerOeffner+
        ' TuerHN '+this.hasTuerOeffnerHN+
        ' Ministry '+this.isMinistryTeam
      ),
      error => console.error('Error storing item', error)
      );

    
    /*
    this.churchtools.getLoginString(personid).then((res)=>{
      debugLog("loginstring=");
      debugLog(JSON.stringify(res.data));
      this.loginstring = JSON.parse(res.data);
    }).catch((err)=>{
      this.loginstring = "";
    })
    */
    ;

  }).catch((err)=>{
    // Gruppen konnten nicht geladen werden (z. B. ChurchTools-Wartung).
    // Bisherige Rechte und Token bleiben erhalten, damit der Türöffner weiter funktioniert.
    debugLog("dropped here with error " + JSON.stringify(err));
    if (username !== undefined && password !== undefined) {
      // Nur bei einer frischen Anmeldung melden; beim App-Start stillschweigend weiterarbeiten.
      alert(this.translate.instant('USER.LOGGED_OUT', { nr: '4' }));
    }
  });
  await Preferences.set({key: 'currentUser', value: JSON.stringify({personid: this.personid, fullusername: this.fullusername,
    isGebetLeiter:this.isGebetLeiter,
    hasTuerOeffner:this.hasTuerOeffner,
    hasTuerOeffnerHN:this.hasTuerOeffnerHN,
    isMinistryTeam:this.isMinistryTeam, shortusername:this.shortusername, explicitusername:this.explicitusername})})
  .then(
    () => debugLog('Stored item currentUser(d)!'),
    error => console.error('Error storing item', error)
  );
  }

  public async saveHomeSettings(settings) {
    this.homescreen.next(settings);
    debugLog('neue Settings: ',settings);
    await Preferences.set({key: 'settings', value: JSON.stringify({settings})})
      .then(
        () => debugLog('Stored item homescreen!'),
        error => console.error('Error storing item', error)
    );
    
  }
  // Gespeicherte Startseiten-Einstellungen um neu hinzugekommene Kacheln ergänzen,
  // damit bestehende Nutzer neue Kacheln (z. B. Kursplattform) auch sehen.
  private mergeWithDefaultHomescreen(saved) {
    if (!Array.isArray(saved)) {
      return this.homescreen_default;
    }
    const known = new Set(saved.map((entry) => entry?.id));
    const missing = this.homescreen_default.filter((entry) => !known.has(entry.id));
    return saved.concat(missing.map((entry) => ({ ...entry })));
  }

  public async resetHomeSettings() {
    debugLog('in userstate reset homescreen to: ');
    //this.homescreen.next(JSON.parse(JSON.stringify(this.homescreen_default)));
    this.homescreen.next(this.homescreen_default);
    await Preferences.remove({key:'settings'});
  }

  //checks if user has permissionID to display Element X on homescreen
  public hasPermission(permissionID) {
    switch (permissionID) {

      case 0 :
        return true;
      case 1 :
        // Part of Ministry Team?
        return this.isMinistryTeam;
    }
  }


 //add a new sermon to the local db
 public addLocalSermon(predigt) {
  debugLog('in userstate - addLocalSermon:',predigt);

  const data: Array<{title: string, pubDate: Date, basedate: string, description: string, url: string, skript: string, youtube: string, savedlocal: Date}> = [{
    title: predigt.title[0],
    pubDate: new Date(predigt.pubDate[0]),
    basedate: predigt.basedate[0],
    description: predigt.description[0],
    url: predigt.enclosure[0].$.url,
    skript: predigt.skript[0],
    youtube: predigt.youtube[0],
    savedlocal: new Date()
  }];
  
  if(this.SermonLocalFiles == null) {
    this.SermonLocalFiles = data;
  } else {
    this.SermonLocalFiles.push(...data);
  }

  //and now sort
  this.SermonLocalFiles.sort( (b, a)=> parseInt(a.basedate,6) - parseInt(b.basedate,6) );
}

//check if the sermon mp3 file is available in the SermonLocalFiles Array
public isFileInArray(mp3file:string) {
  debugLog(this.SermonLocalFiles);
  const filename = mp3file.split('/audio/').pop();
  for(var index in this.SermonLocalFiles) {
    if (this.SermonLocalFiles[index].url.indexOf(filename) > -1) {
      debugLog('found on pos '+index);
      return index;
    }
  }
  return -1;
}
//remove a sermon from local Sermon Array by its mp3 name
public removeLocalSermon(fname) {
  let pos = <number>this.isFileInArray(fname);
  if (pos > -1) {
    this.SermonLocalFiles.splice(pos,1);
    debugLog('removedlocalSermon '+fname+'! Now new list=');
    debugLog(this.SermonLocalFiles);
  }
}

 //save localSermons in nativeStorage when leaving Mediathek 
 public async saveLocalSermons() {

    debugLog('but now only safe simple value');
    //this.nativeStorage.setItem('localSermons', {property: "Wert"} )
    await Preferences.set({key: 'localSermons', value: JSON.stringify(this.SermonLocalFiles) })
      .then(
        () => debugLog('Stored item localSermons!'),
        error => console.error('Error storing localSermons', error)
    );

    const localSermons = await Preferences.get({key: 'localSermons'});
    
  }

  //do cronjobs -> auto remove old sermons?
  public doCronjobs() {
    this.platform.ready().then(
      async () => {
     
      debugLog('cronjobs to do?');
      let files2remove = [];
      
  
      // let diffInDays = Date.now()
      const currentDate = new Date();
      currentDate.setDate(currentDate.getDate() - 1);
      
      // let diffInDays = <number>this.momentjs( Date.now() ).format('YYMMDD') - <number>this.momentjs( this.lastCronCheck ).format('YYMMDD');

      if (currentDate > this.lastCronCheck) {

        //set SermonLocalArray if still empty
        if (this.SermonLocalFiles?.length < 1) {
          await Preferences.get({key: 'localSermons'}).then((localSermons)=>{
            let data = JSON.parse(localSermons.value);
            this.SermonLocalFiles = data;
          });
        }
        await Preferences.get({key: 'settings_cache'}).then((settings_cache)=>{
            let data = JSON.parse(settings_cache.value);
            this.cleanupDays = data?.autocleanup;
          },
          error => console.error(error)
        );

        this.lastCronCheck = new Date( Date.now() );
        debugLog('delete files after '+this.cleanupDays+' days');
        
        for(var index in this.SermonLocalFiles) {
          let delOn = new Date ( new Date( this.SermonLocalFiles[index].savedlocal ).getTime() + (this.cleanupDays * 60*60*24*1000) );
  //let delOn = new Date (); //temp - delete today!!
          debugLog('file '+this.SermonLocalFiles[index].url+' saved on '+ this.SermonLocalFiles[index].savedlocal+ 'and del on '+delOn );
          if ( new Date() > delOn ) {
            debugLog('have to del '+this.SermonLocalFiles[index].url);
            files2remove.push( {mp3name: this.SermonLocalFiles[index].url, skript: this.SermonLocalFiles[index].skript} );
          }
        }
      }

      //now are there files to del?
      for(var index in files2remove) {
        if (files2remove[index].skript != "") {
          //this.file.removeFile(this.file.documentsDirectory + MEDIA_FOLDER_NAME, files2remove[index].skript.split('/').pop()).then((ret) => 
          Filesystem.deleteFile({path: MEDIA_FOLDER_NAME+'/'+files2remove[index].skript.split('/').pop(), directory: Directory.Data}).then((ret) => {
          }, (error) => {
            debugLog('error deleting: '+error);
          });
        }

        let fname = files2remove[index].mp3name.split('/').pop();
        //this.file.removeFile(this.file.documentsDirectory + MEDIA_FOLDER_NAME, fname).then((ret) => 
        Filesystem.deleteFile({path: MEDIA_FOLDER_NAME+'/'+fname, directory: Directory.Data}).then((ret) => {

        }, (error) => {
          debugLog('error deleting: '+error);
        });
      }

      let updateLocalSermons = false;
      for(var index in files2remove) {
        updateLocalSermons = true;
        this.removeLocalSermon(files2remove[index].mp3name);
      }
      if (updateLocalSermons) {
        this.saveLocalSermons();
        this.AppPageMedienInit = true;
      }

    }); //platf ready

    //}
  }


  public async userLoggedOut(){
    this.loggedin = false;
    this.personid = 0;
    this.isGebetLeiter = false;
    this.hasTuerOeffner = false;
    this.hasTuerOeffnerHN = false;
    this.isMinistryTeam = false;
    this.logintoken = "";
    this.fullusername = "";
    this.shortusername = "";
    this.explicitusername = "";
    await Preferences.remove({key: 'currentUser'});
    await Preferences.remove({key: 'usertoken'});
    await Preferences.remove({key: UserstateService.KEY_VERIFIED_AT});
    await Preferences.remove({key: 'CheckinDataStorage'});
    await this.campusService.zuruecksetzen();
    debugLog("user has been logged out");
    alert(this.translate.instant('USER.LOGGED_OUT_SELF'));
  }

}
