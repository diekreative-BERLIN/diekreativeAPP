import { TranslateService } from '@ngx-translate/core';
import { Component, OnDestroy, ViewChild, ViewEncapsulation } from '@angular/core';
import { MatAccordion } from '@angular/material/expansion';
import { Router } from '@angular/router';
import { AlertController, ModalController } from '@ionic/angular';

//modal popover
import { PopoverController } from '@ionic/angular';
import { GdCheckinPage } from '../gd-checkin/gd-checkin.page';
import { GeneralPage } from '../modals/general/general.page';


//timezone
import moment from 'moment-timezone';
//Churchtools connector
import { ChurchapiService } from '../connectors/churchapi.service';
import { EventsService } from '../connectors/events.service';
import { Preferences } from '@capacitor/preferences';
import { Platform } from '@ionic/angular';
import { FileOpener, FileOpenerOptions } from '@capacitor-community/file-opener';


//alert
//import { AlertController } from '@ionic/angular';
//File transfer
import { Filesystem, Directory } from '@capacitor/filesystem';
//In App Browser
import { DefaultSystemBrowserOptions, InAppBrowser } from '@capacitor/inappbrowser';
import { UserstateService } from '../userstate.service';
import { CampusService } from '../campus.service';
import { Network } from '@capacitor/network';
import { PluginListenerHandle } from '@capacitor/core';
import { formatNotesToHtml } from '../utils/notes-format';
import { debugLog } from '../debug';

//download file withouth FileTransfer - https://stackoverflow.com/questions/61892608/how-to-download-file-from-url-in-ionic-5-without-using-filetransfer
//14.07.23: did not work - deactivate again
//import { HTTP } from '@awesome-cordova-plugins/http/ngx';

const MEDIA_FOLDER_NAME = 'temp_files';

@Component({
  selector: 'app-gottesdienste',
  templateUrl: './gottesdienste.page.html',
  styleUrls: ['./gottesdienste.page.scss'],
  encapsulation: ViewEncapsulation.None
})
export class GottesdienstePage implements OnDestroy {
  //use of moment.js library
  momentjs: any = moment;
  timeout;
  modalDataReturned: any
  fixForCurrentTimeZone = new Date().getTimezoneOffset() / -60;
  //here creating object to access file transfer object.
  timestampLocal;
  isGodiToday;
  eventProgressState;
  Weekday;
  personid;
  isUserLoggedIn = false;
  didReadNextEvent = false;
  checkinActivateSpan = 2.0;  //sets how many hours before event start QR checkin should be visible
  SkriptAvailable = 0;
  SkriptPathLocal;
  ZoomAvailable=0;
  LiveVoiceAvailable=0;
  YTAvailable=0;
  ZoomLink;
  LiveVoiceLink;
  YTLink;
  SkriptLink;
  MVideo;
  MScript;
  familyQRdata = [];
  groupid = 183; //currently we preset groups to 'GoDi im MW'

  fakeNow;
  isFakeNow = false;
  
  AppPageGodiTimestamp = 1601000000000;
  //AppPageGodiWeekdayNextEvent = -1;

  AppPageGodiEvntStart = "";
  AppPageGodiEvntEnd = "";

  AppPageGodiInfoDate = "";
  AppPageGodiInfo = "";
  /** Kalender, aus dem die gespeicherten Gottesdienst-Infos stammen (Standortwechsel -> neu laden) */
  AppPageGodiKalender: number = null;
  AppPageGodiInfotext = "";
  /** Infotext mit aufgelöster ChurchTools-Formatierung (Markdown/HTML) für die Anzeige */
  get AppPageGodiInfotextHtml(): string {
    return formatNotesToHtml(this.AppPageGodiInfotext);
  }
  //nov '22 -> no more qr checkin needed -> deactivated!
  //AppPageGodiQRcheckin = true;
  AppPageGodiQRcheckin = false;

  AppPageGoDiQRcheckinCode = "false";

  private pendingGoDiLoad?: Promise<void>;
  /** Nach so vielen Minuten werden die Gottesdienst-Infos beim Betreten der Seite neu geladen */
  private readonly godiReloadMinutes = 10;
  private networkListener?: PluginListenerHandle;

  /**
   * Livestream (YouTube) und Übersetzung (Zoom/LiveVoice) gibt es nur für den Hauptcampus (Motorwerk),
   * von dort wird gestreamt. Die anderen Campusse zeigen den Stream per Beamer -> dort nur das Skript.
   * Ohne Standortauswahl ("Alle Standorte") gelten die Angaben des Hauptcampus.
   */
  get zeigeStreamLinks(): boolean {
    const id = this.campus.aktiverCampusId.value;
    return id == null || this.campus.istHauptCampus(id);
  }

  constructor (
    private churchtools:ChurchapiService,
    private events:EventsService,
    private platform: Platform,
    private popover:PopoverController,
    private modalController: ModalController,
    public userState: UserstateService,
    private alertController: AlertController,
    private translate: TranslateService,
    private campus: CampusService
    //private nativeHTTP: HTTP
  ) {
    // Wieder online (z.B. Flugmodus aus): Gottesdienst-Infos neu laden, falls sie offline nicht geladen werden konnten
    Network.addListener('networkStatusChange', (status) => {
      if (status.connected) {
        debugLog('wieder online -> Gottesdienst-Infos neu laden');
        this.AppPageGodiTimestamp = 12345;
        this.setUpThings();
      }
    }).then((handle) => this.networkListener = handle);

    platform.ready().then(async () => {

      debugLog('platform is ready -> we are at START..');
      Filesystem.readFile({
        path: MEDIA_FOLDER_NAME,
        directory: Directory.Data
      }).then((result) => {}).catch((error) => {
        Filesystem.mkdir({
          path: MEDIA_FOLDER_NAME,
          directory: Directory.Data,
          recursive: false
        });
      }
      );
      //getPersonID
      await Preferences.get({key: 'currentUser'}).then((result) => {
        let user = JSON.parse(result.value);
        this.personid = user.personid;
        this.personid = user?.personid;
        debugLog('personID='+this.personid);
        this.isUserLoggedIn = true;
      });

      //this.groupid = 183; //currently we preset groups to 'GoDi im MW'

      //AppPageGoDi Storage read
      await Preferences.get({key: 'AppPageStorage'}).then((result) => {
        const AppPg = JSON.parse(result.value);
        if (AppPg) {
          debugLog('CHECK: app storage read OKAY');
          this.AppPageGodiTimestamp = AppPg.godi_timestamp;

          this.AppPageGodiEvntStart = AppPg.godi_start;
          this.AppPageGodiEvntEnd = AppPg.godi_end;

          this.AppPageGodiInfoDate = AppPg.godi_infodate;
          this.AppPageGodiInfo = AppPg.godi_info;
          this.AppPageGodiInfotext = AppPg.godi_infotext;
          this.AppPageGodiKalender = AppPg.godi_kalender ?? null;

          debugLog("-> godi qrcheckin: "+AppPg.godi_qrcheckin);

          //2021-03-31 check if QR checkin is activated for Motorwerk GoDi
          if (AppPg.godi_qrcheckin  == "false") {
            debugLog('@Init QR Checkin false.. should it not be true? goto check!!');
            this.getGoDiEventDetails();
          }

          /*
          this.AppPageGoDiQRcheckinCode = AppPg.godi_qrcheckincode;
          this.familyQRdata = AppPg.godi_qrcheckincode; //also store here because we need this info if we do checkin()
          if (this.AppPageGoDiQRcheckinCode == '' || this.isUserLoggedIn == false) {this.AppPageGoDiQRcheckinCode = "false"}
          */
          debugLog('infos from AppStorage: timestamp:'+this.AppPageGodiTimestamp+' Startzeit:'+this.AppPageGodiEvntStart+' Ende:'+this.AppPageGodiEvntEnd+' InfoDate:'+this.AppPageGodiInfoDate+' AppPageGodiInfo:'+this.AppPageGodiInfo+' AppPageGodiInfotext='+this.AppPageGodiInfotext+' AppPageGodiQRcheckin:'+this.AppPageGodiQRcheckin);
          debugLog('now setup things');
          this.setUpThings();
        } else {
          debugLog('CHECK: app storage read NOT POSSIBLE');
          this.setTimeStamp();
          this.AppPageGodiTimestamp = this.timestampLocal;
          this.getNextGoDiEvents(0);
          this.getGoDiEventDetails();
          /*
          if(this.AppPageGodiQRcheckin) {
            this.getQRCodesForFamily(2);
            //this.getQRCode(this.personid, this.groupid);
          }
          */
        }
      }, (error) => {
        debugLog('CHECK: app storage read ERROR');
        this.setTimeStamp();
        this.AppPageGodiTimestamp = this.timestampLocal;
        this.getNextGoDiEvents(0);
        this.getGoDiEventDetails();
        /*
        if(this.AppPageGodiQRcheckin) {
          this.getQRCodesForFamily(3);
          //this.getQRCode(this.personid, this.groupid);
        }
        */
      });
      debugLog('is user loged in: '+this.isUserLoggedIn);
      if (this.isUserLoggedIn) {
        this.readFromCheckinData();
      }

    });
      
    }


    private async readFromCheckinData() {
      //GodiCheckin Storage
      await Preferences.get({key: 'CheckinDataStorage'}).then((result) => {
        const GodiCheck = JSON.parse(result.value);
        if (GodiCheck) {
          debugLog('CHECK: app storage GoDiCheck read OKAY');
          debugLog("qrcode="+GodiCheck.godi_qrcheckincode);
          this.AppPageGoDiQRcheckinCode = GodiCheck.godi_qrcheckincode;
          this.familyQRdata = GodiCheck.godi_qrcheckincode; //also store here because we need this info if we do checkin()
          if (this.AppPageGoDiQRcheckinCode == '' || this.isUserLoggedIn == false) {this.AppPageGoDiQRcheckinCode = "false"}
          debugLog('infos from GodiCheck: AppPageGodiQRcheckin:'+this.AppPageGodiQRcheckin+ ' AppPageGoDiQRcheckinCode:'+this.AppPageGoDiQRcheckinCode);
        } else {
          debugLog('CHECK: app storage GoDiCheck read NOT POSSIBLE');
          if(this.AppPageGodiQRcheckin) {
            this.getQRCodesForFamily(2);
          }
        }
      }, (error) => {
        debugLog('CHECK: app storage GoDiCheck read ERROR');
        if(this.AppPageGodiQRcheckin) {
          this.getQRCodesForFamily(3);
        }
      });
    }

  
  //detect doublicated values - taken from https://stackoverflow.com/questions/59562502/how-to-find-duplicates-from-list-of-array-in-angular-6-using-some
  uniqueData(array, key) {
    // create new objects for use
    var uniqueArray = [];
    var map = new Map();
  
    // loop through the array
    array.forEach((user,index) => {
      //check if the key already exists if exists do not push else push
      if (!map.get(user[key])) {
        map.set(user[key], user[key]);
        uniqueArray.push(user);
      }
    });
    return uniqueArray;
  }


  /*
  * checkin button clicked -> prepare infos and then show QR code(s)
  */
async checkin(){

    //1. Daten bereinigen
    //var daten = this.uniqueData(this.familyQRdata, 'personid');
    var daten = this.familyQRdata;
    //var daten = this.familyQRdata;
    //2. Ablaufdaten auslesen und Gueltigkeit bestimmen
    this.momentjs.tz.setDefault('Europe/Berlin');
    let timestampLocal = this.momentjs().format("X");
    let ablauf;
    let is3gok;
    let checkinQRitems = [];
    let saveUpdatedCodes = false;
    
    debugLog('id | name | qrcode | validity | is3gok ');
    for(let zeile of daten){  
      debugLog(zeile.personid + "|" + zeile.name + "|" + zeile.qrcode + "|" + zeile.validity);
      ablauf = this.momentjs(zeile.validity).format("X");

      is3gok = false;
      if (timestampLocal < ablauf && ablauf != 'Invalid date') {

        is3gok = true;

      } else {

        //query new validity (but only if we're online)
        // 2026-11-27: /checkin/validity gibt es in der API nicht (QR-Checkin abgeschaltet) -> auskommentiert
        /*
        if (this.userState.isOnline) {
          //get validity from db and compare wit timestamp !!with async/await!!
          await this.churchtools.getCheckValidity(zeile.personid).then((result)=>{
            ablauf = this.momentjs(JSON.stringify(JSON.parse(result.data)), "YYYYMMDD H:mm:ss").format("X");

            if (timestampLocal < ablauf && ablauf != 'Invalid date') {
              is3gok = true;
              saveUpdatedCodes = true;
            }
          });
        }
        */

      }

      //save to items
      let item = [{"name":"","qrcode":"", "is3gok":false}];
      item[0].name=zeile.name;
      item[0].qrcode=zeile.qrcode+"/"+zeile.personid+"/"+this.groupid;
      item[0].is3gok=is3gok;
      checkinQRitems.push(item[0]);

    }

    if (saveUpdatedCodes) {
      this.familyQRdata = checkinQRitems;
      this.saveCheckinCodes();
    }
    
    //zum testen.. checkinQRitems = [{"name":"Marc","qrcode":"abc", "is3gok":true}];
    debugLog('nun haben wir folgende Werte:');
    debugLog(checkinQRitems);


    await this.popover.create({component:GdCheckinPage,
      componentProps: {
        QRFamilyData: checkinQRitems,
        QRGroupID: this.groupid
      },
      cssClass: 'modal_qr_popover',
      backdropDismiss:true,
      showBackdrop:false
      }).then((popoverElement)=>{
        popoverElement.onDidDismiss().then((ret)=>{
          if (JSON.parse(JSON.stringify(ret)).data == "reload_family") {
            this.getQRCodesForFamily(0);
          }

        });
        popoverElement.present();
      })
  
  }

  //save GoDi Info
  public async saveGoDiInfo() {
    debugLog('>>>>>> SAVE!!! saveGoDiInfo: godi_timestamp: '+this.AppPageGodiTimestamp+', godi_start:'+this.AppPageGodiEvntStart+', godi_end:'+ this.AppPageGodiEvntEnd + ', godi_infodate: '+this.AppPageGodiInfoDate+', godi_info: '+this.AppPageGodiInfo+', godi_infotext: '+this.AppPageGodiInfotext+', godi_qrcheckin: '+this.AppPageGodiQRcheckin);
    await Preferences.set({key: 'AppPageStorage', value: JSON.stringify({godi_timestamp: this.AppPageGodiTimestamp, godi_start: this.AppPageGodiEvntStart, godi_end: this.AppPageGodiEvntEnd, godi_infodate: this.AppPageGodiInfoDate, godi_info: this.AppPageGodiInfo, godi_infotext: this.AppPageGodiInfotext, godi_qrcheckin: this.AppPageGodiQRcheckin, godi_kalender: this.AppPageGodiKalender})}).then(
      () => debugLog('Stored AppPageStorage item!'),
      error => console.error('Error storing AppPageStorage item', error)
    );
  }
  public async saveCheckinCodes() {
    debugLog('>>>>>> SAVE!!! : godi_qrcheckincode: '+this.familyQRdata);
    await Preferences.set({key: 'CheckinDataStorage', value: JSON.stringify({godi_qrcheckincode: this.familyQRdata})}).then(
      () => debugLog('Stored CheckinDataStorage item!'),
      error => console.error('Error storing CheckinDataStorage item', error)
    );
  }

  //read GoDi Events within next 7 days
  public getNextGoDiEvents(readNextDay): Promise<void> {
    const kalenderId = this.campus.godiKalenderId;
    this.pendingGoDiLoad = this.churchtools.getNextGoDiEvents(kalenderId).then((result)=>{
      debugLog('nextGoDi Services Kalender '+kalenderId+' (readNextDay? '+readNextDay+'): ' + result.data);
      if (!Array.isArray(result.data) || result.data.length == 0) {
        debugLog('keine Gottesdienste im Kalender '+kalenderId+' gefunden');
        return;
      }
      this.AppPageGodiKalender = kalenderId;
      //let retval = JSON.parse(JSON.stringify(result)).data ;
      //this.momentjs.tz.setDefault('Europe/Berlin');
      let i=0;
      let starttime = this.momentjs( (result.data[i].start) * 1000).subtract(this.fixForCurrentTimeZone, 'h');
      //get next Event > consider if result still holds current event - if so, then read next id.
      if (readNextDay>0) {
        if (result.data.length > 1 && this.momentjs( starttime ).format('YYMMDD') == this.momentjs( this.timestampLocal ).format('YYMMDD') ) {
          i=1;
          starttime = this.momentjs( (result.data)[i].start * 1000).subtract(this.fixForCurrentTimeZone, 'h');
        }
      }
      let endtime = this.momentjs( (result.data[i].ende) * 1000).subtract(this.fixForCurrentTimeZone, 'h');
      this.AppPageGodiEvntStart = starttime;
      this.AppPageGodiEvntEnd = endtime;
      let infotext =  result.data[i].notes ;
      let infodate = this.momentjs( starttime ).format('DD.MM.YYYY');
      let info = this.momentjs( starttime ).format(this.translate.instant('GODI.TIME_FORMAT')) + ', ' + result.data[i].bezeichng ;
      //this.AppPageGodiWeekdayNextEvent = this.momentjs( starttime ).format('d') ;
  debugLog('weekday next event = '+this.momentjs( starttime ).format('d')+' Date: '+info+ '  (start:'+starttime+' , end:'+endtime+')');
      this.AppPageGodiInfoDate = infodate;
      this.AppPageGodiInfo = info;
      this.AppPageGodiInfotext = infotext;
  debugLog('infos nun da??? '+this.AppPageGodiInfotext);
      //todo: muss aber bei QR Code nochmal gespeichert werden..
      this.saveGoDiInfo();
      // Zustand (heute / läuft / vorbei) mit den neuen Daten neu berechnen –
      // setUpThings() hat ihn vorher noch mit den alten Daten bestimmt
      this.setUpThings();
    }).catch((error)=>{
      // z.B. offline: nicht als "heute gelesen" markieren, damit beim nächsten Mal neu geladen wird
      debugLog('getNextGoDiEvents fehlgeschlagen', error);
      this.AppPageGodiTimestamp = 12345;
    });
    return this.pendingGoDiLoad;
  }

  //read details for Event - especially if event has qr checkin code activated
  public getGoDiEventDetails() {
    this.churchtools.getGoDiEventDetails(this.groupid).then((result)=>{
      debugLog("GoDi Event Info:" +JSON.stringify(JSON.parse(result.data)));
      //nov '22 - no more needed!
      //this.AppPageGodiQRcheckin = (JSON.parse(result.data)).data.settings.qrCodeCheckin;
      this.AppPageGodiQRcheckin = false;
    });
  }

  //check if person is in Group
  //not needed - if Person is not in Group, we get an error with getQRCode. That's enough information that we need
  public checkPersonInGroup() {
    debugLog('check person '+this.personid+' in group?');
    this.churchtools.checkPersonInGroup(this.personid).then((result)=>{
      let daten = (result.data)[0].group.domainIdentifier;
      debugLog( 'daten: '+daten );
      //let daten = (JSON.parse(result.data));

      //for (var data of (JSON.stringify(result.data))) {
        //group.domainIdentifier
      //}

    });
  }

  //getQRCode for Person
  /*
  public getQRCode(personID, groupID) {
    debugLog('in get qr code.. for person '+personID);
    this.churchtools.getQRCode(personID, groupID).then((result)=>{
      debugLog('qrcode: '+JSON.parse(JSON.stringify(JSON.parse(result.data))).data.token );
        this.AppPageGoDiQRcheckinCode = (JSON.parse(result.data)).data.token + '/' + personID + '/' + groupID;
        //qr code mit dazu sichern
        this.saveGoDiInfo();
    }).catch((err)=>{
      debugLog("Error getting qrcode"+JSON.stringify(err));
        this.AppPageGoDiQRcheckinCode = "false";
    })
  }
  */

  //getQRCodes for Person and his/her relatives
  public async getQRCodesForFamily_old(number) {
    debugLog('get qr code for whole family..'+number);
    this.familyQRdata = [];
    let tempFamilyData = [];
    let zeile = [{"personid":"","name":"","qrcode":"","validity":""}];
    // "is3gok":false}];
    //let ablauf = this.momentjs('2021-11-13T09:50:00Z').subtract(this.fixForCurrentTimeZone, 'h');

  debugLog('lies für person id '+this.personid);

    //1. add current person to array
    zeile[0].personid=this.personid;
    zeile[0].name=this.userState.fullusername;
    //zeile[0].qrcode=this.AppPageGoDiQRcheckinCode;
    await this.churchtools.getQRCode(this.personid, this.groupid).then((result)=>{
      let tempdata = result.data.data.token;
      debugLog('2) qrcode wert: ' + tempdata );
      zeile[0].qrcode=tempdata;
      tempFamilyData.push(zeile[0]);
    }).catch((err)=>{
      debugLog("Error getting qrcode"+JSON.stringify(err));
      this.AppPageGoDiQRcheckinCode = "false";
    })

    //2. add relatives to array
    await ​this.churchtools.getRelationships(this.personid).then((result)=>{

      let daten = (result.data);
      for (var i=0; i < daten.data.length; i++) {

          let zeile = [{"personid":"","name":"","qrcode":"","validity":""}];
          zeile[0].personid=daten.data[i].relative.domainIdentifier;
          zeile[0].name=daten.data[i].relative.title;
          //save Data
          tempFamilyData.push(zeile[0]);
     }
    })

    debugLog("beim auslesen direkt:");
    debugLog(tempFamilyData);
    debugLog('tempFamilyData length='+tempFamilyData.length);

    //3. add QR code where info is missing
    for (var i=0; i < tempFamilyData.length; i++) {
      debugLog('qrcode? "'+tempFamilyData[i].qrcode+'" personid='+tempFamilyData[i].personid+' groupid='+this.groupid);
      if (tempFamilyData[i].qrcode == '') {
        debugLog('okay emtpy code -> query!');

        await this.churchtools.getQRCode(tempFamilyData[i].personid, this.groupid).then((result)=>{
          let tempdata = result.data.data.token;
          debugLog('4missing) qrcode wert: ' + tempdata );
          tempFamilyData[i].qrcode = tempdata
        }).catch((err)=>{
          debugLog("4)Error getting qrcode"+JSON.stringify(err));
        })

      }
    }

    debugLog("mit QR Code bei Relatives ergänzt:");
    debugLog(tempFamilyData);

    //4. loop through current tempFamilyData and get validity for entries which have a valid qrcode
    for (var i=0; i < tempFamilyData.length; i++) {
      if (tempFamilyData[i].qrcode != '') {
        // 2026-11-27: /checkin/validity gibt es in der API nicht (QR-Checkin abgeschaltet) -> auskommentiert
        /*
        let ablauf = '';
        await this.churchtools.getCheckValidity(tempFamilyData[i].personid).then((result)=>{
          ablauf = this.momentjs(result.data, "YYYYMMDD H:mm:ss").format("X");
          tempFamilyData[i].validity = ablauf;
        })
        */
        this.familyQRdata.push(tempFamilyData[i]);
      }
    }

    this.saveCheckinCodes();

  }

  //getQRCodes for Person and his/her relatives through our own API function -> delivers complete data including qrcode and validity
  public async getQRCodesForFamily(number) {
    debugLog('get qr code for whole family..'+number+' (personID '+this.personid+', groupID '+this.groupid+')');
    this.familyQRdata = [];

    // 2026-11-27: /checkin/familyqr gibt es in der API nicht (QR-Checkin abgeschaltet) -> auskommentiert.
    // Der Aufruf lief bisher immer in den Fehlerfall, daher hier direkt dessen Ergebnis:
    this.AppPageGoDiQRcheckinCode = "false";
    /*
    await this.churchtools.getFamilyQRcodes(this.personid, this.groupid).then((result)=>{
      debugLog(result);
      let tempdata = result.data;
      this.familyQRdata = tempdata;

      this.saveCheckinCodes();

    }).catch((err)=>{
      debugLog("Error getting FamilyQRcode"+JSON.stringify(err));
      this.AppPageGoDiQRcheckinCode = "false";
    })
    */

  }

//check wether an object is emtpy or not
private isEmpty(obj) {
  return Object.keys(obj).length === 0;
}


  /**
   * we get here every time, the GodiPage is entered and AppPage Infos are read from storage
   * what happens here?
   * 1. if current day = day where the upcoming event happens
   *    NO:  set isGodiToday=0 and leave page with infos as it is
   *    YES: set isGodiToday=1
   *         and check if current time within Event timeframe (1/2hr before start until end)
   *         if YES: set eventProgressState=0 (x min before start) or 1, if NO: before? set eventProgressState=-1, after? set eventProgressState=2
  **/
  public setUpThings(){
    debugLog('>>>> in SetupThings<<<< (eventStart:'+this.AppPageGodiEvntStart+')');
    if (this.AppPageGodiEvntStart==undefined) {this.AppPageGodiTimestamp = 12345;}
    //set local timestamp
    this.setTimeStamp();

    this.Weekday = this.momentjs(this.timestampLocal).format('YYYYMMDD');
    let Hour = ( (this.momentjs(this.timestampLocal).format('H')*1.0)+(this.momentjs( this.timestampLocal ).format('m')/60) );

    //last timestamp same day? (oder Standort gewechselt -> Gottesdienst des neuen Standorts lesen)
    if (this.momentjs( this.AppPageGodiTimestamp ).format('YYMMDD') != this.momentjs( this.timestampLocal ).format('YYMMDD')
        || this.AppPageGodiKalender != this.campus.godiKalenderId ) {
      //alert('different timestamp -> read from CT');
      //different read timestamp!
      debugLog('last timestamp '+this.momentjs( this.AppPageGodiTimestamp ).format('YYMMDD') +' is not same date as now '+this.momentjs( this.timestampLocal ).format('YYMMDD') );
      //set new timestamp in db
      this.AppPageGodiTimestamp = this.timestampLocal;
      //read GoDi Info
      this.getNextGoDiEvents(0);
      this.didReadNextEvent = false;
    }

    
    let evnt_day  = this.momentjs( this.AppPageGodiEvntStart ).format('YYYYMMDD');
    let evnt_hour = ( (this.momentjs( this.AppPageGodiEvntStart ).format('H')*1.0)+(this.momentjs( this.AppPageGodiEvntStart ).format('m')/60) );
    let evnt_end  = ( (this.momentjs( this.AppPageGodiEvntEnd ).format('H')*1.0)+(this.momentjs( this.AppPageGodiEvntEnd ).format('m')/60) );

    //1. check: is church service today?
    debugLog('Event:  Tag='+evnt_day+' Zeit='+evnt_hour);
    debugLog('Aktuell Tag='+this.Weekday+' Zeit='+Hour );

    //1. if current day = day where the upcoming event happens?
    if (this.Weekday == evnt_day) { // volles Datum, nicht nur Wochentag (sonst gilt der nächste Sonntag als "heute")
      clearTimeout(this.timeout);
      this.isGodiToday = 1;

      if (Hour < (evnt_hour - this.checkinActivateSpan)) {
        this.eventProgressState = -1;
        this.setTimeout2Actualize((evnt_hour - this.checkinActivateSpan) - Hour);
      } else if ((Hour >= (evnt_hour - this.checkinActivateSpan)) && (Hour < evnt_end)) {
        this.eventProgressState = 0;
        if (Hour >= evnt_hour) {
          this.eventProgressState = 1;
          this.setTimeout2Actualize(evnt_end - Hour);
        } else {
          this.setTimeout2Actualize(evnt_hour - Hour);
        }
        
      } else {
        this.eventProgressState = 2;
      }
    } else {
      this.isGodiToday = 0;
      this.eventProgressState = '';
    }

    //temp
    /*
    if (this.AppPageGodiQRcheckin) {
      this.getQRCodesForFamily(7);
    }
    */
//temp - this.isGodiToday = 1; this.eventProgressState = 1; this.LiveVoiceAvailable = 1; this.YTAvailable = 1; this.SkriptAvailable = 1; //temp
    debugLog('isGodiToday='+this.isGodiToday+' eventProgressState='+this.eventProgressState);
    if (this.isGodiToday == 1) {
      if (this.eventProgressState == 0 || this.eventProgressState == 1) {
        if (this.AppPageGoDiQRcheckinCode == "false" && this.AppPageGodiQRcheckin) {
          this.getQRCodesForFamily(1);
          //this.getQRCode(this.personid, this.groupid);
        }
        if (this.eventProgressState == 1) {

          if (this.ZoomAvailable==0 || this.LiveVoiceAvailable==0 || this.YTAvailable==0 || this.SkriptAvailable==0) {
            debugLog('hole links für schichten:')
            this.events.getEventLinks().then((result)=>{
              debugLog(result.data);
              //this.items = JSON.parse(result.data);
              this.SkriptLink = (result.data).skript; //here we get also the script link

              let EventLinkDate = (result.data).date;
              debugLog('Datum für next Link:'+EventLinkDate+' (mit Format='+moment( EventLinkDate, 'DD.MM.YYYY' ).format('YYMMDD')+') GoDi Event='+this.momentjs( this.AppPageGodiEvntStart ).format('YYMMDD'));
              //only show zoom and YT link for the current Event
              //if (moment( EventLinkDate, 'DD.MM.YYYY' ).format('YYMMDD') == this.momentjs( this.AppPageGodiEvntStart ).format('YYMMDD')) {
                if (1) { //test
                this.ZoomLink = (result.data).zoom;
                this.LiveVoiceLink = (result.data).livevoice;
                this.YTLink = (result.data).youtube;
                this.MVideo = (result.data).mvideo;
                this.MScript = (result.data).mscript;
                
                debugLog('ZoomLink=');
                debugLog(this.ZoomLink);
                debugLog('LiveVoiceLink=');
                debugLog(this.LiveVoiceLink);
                debugLog('YTLink=');
                debugLog(this.YTLink);

                if (this.isEmpty(this.ZoomLink) || this.ZoomLink === 'n/a') {
                  this.ZoomAvailable = -1
                } else {
                  this.ZoomAvailable = 1
                }
                if (this.isEmpty(this.LiveVoiceLink) || this.LiveVoiceLink === 'n/a') {
                  this.LiveVoiceAvailable = -1
                } else {
                  this.LiveVoiceAvailable = 1
                }
                if (this.isEmpty(this.YTLink) || this.YTLink === 'n/a') {
                  this.YTAvailable = -1
                } else {
                  this.YTAvailable = 1
                }
              } else {
                this.ZoomAvailable = -1
                this.LiveVoiceAvailable = -1
                this.YTAvailable = -1
              }

              let url = encodeURI(this.SkriptLink);

              //this.downloadFileAndStore(url);
              
              //here initializing object. 

              // here iam mentioned this line this.file.externalRootDirectory is a native pre-defined file path storage. You can change a file path whatever pre-defined method.  
              Filesystem.downloadFile({
                url: url,
                path: MEDIA_FOLDER_NAME + '/' + 'skript.pdf',
                directory: Directory.Data,
                recursive: true
              }).then(async (result) => {
                debugLog('downloaded file: ' + result.path);
                // Ohne hochgeladenes Skript leitet der Server auf eine HTML-Seite um –
                // dann keinen Skript-Button zeigen, sonst öffnet sich eine leere Datei
                if (!(await this.isPdfFile(MEDIA_FOLDER_NAME + '/' + 'skript.pdf'))) {
                  debugLog('Predigtskript ist kein gültiges PDF -> nicht anzeigen');
                  this.SkriptAvailable=-1;
                  return;
                }
                this.SkriptPathLocal = result.path;
                this.SkriptAvailable=1;
              }).catch((error) => {
                console.error('download error: ' + error);
                this.SkriptAvailable=-1;
              });

            });
          }

        }
      } else if (this.eventProgressState > 1) {
        if (!this.didReadNextEvent) {
          this.getNextGoDiEvents(1);
          this.didReadNextEvent = true;
        }
      }

    }

  }

  @ViewChild(MatAccordion) accordion: MatAccordion;

  setTimeStamp() {
    if (!this.isFakeNow) {
    this.momentjs.tz.setDefault('Europe/Berlin');
    this.timestampLocal = this.momentjs();
    }
  }

  //set timer - if we do not leave page - auto actualize when event starts or ends
  setTimeout2Actualize(timeoutHour) {
    debugLog('>timeout: '+timeoutHour);
    let timeoutMs = (timeoutHour * 3600000) + 1500;
    this.timeout = setTimeout(() => {
      this.setUpThings();
    }, timeoutMs);
  }
  

  showGoDiDetails(infoQR) {
    //replace('\n\r', '<br/>').replace('\n', '<br/>').replace('\r', '<br/>')
    let message = formatNotesToHtml(this.AppPageGodiInfotext);
    if (infoQR && this.AppPageGodiQRcheckin) {
      const zeit = this.momentjs( this.AppPageGodiEvntStart ).subtract(this.checkinActivateSpan, 'hours').format(this.translate.instant('GODI.QR_TIME_FORMAT'));
      message = message+'<br/><br/>'+formatNotesToHtml(this.translate.instant('GODI.QR_AVAILABLE_FROM', { zeit }));
    }
    //alert(message);
    
    this.alertController.create({
      header: this.translate.instant('GODI.INFO'),
      //cssClass:'alert-class',
      message: message,
      buttons: [
        {
          text: 'Ok'
        }
      ],
    }).then(res => {
      res.present();
    });
    
  }



  /*
  * detect needed updates when we enter GoDi Page without App restart
  */
  async ionViewDidEnter() {
    debugLog('----> ionViewDidEnter: isUserLoggedIn='+this.isUserLoggedIn+' (qrcode: '+this.AppPageGoDiQRcheckinCode+')'+' GodiToday?'+this.isGodiToday);
    //if we were already on godi page and then have logged in, then we need to set the corresponding infos
    if (!this.isUserLoggedIn) {
      await Preferences.get({key: 'currentUser'}).then((result) => {
        const user = JSON.parse(result.value);
        this.personid = user?.personid;
        debugLog('personID='+this.personid);
        this.isUserLoggedIn = true;
      });
      if (this.isUserLoggedIn) {
        this.readFromCheckinData();
      }
    }

    this.setTimeStamp();
    debugLog('timestamp saved: '+this.momentjs( this.AppPageGodiTimestamp ).format('YYMMDD') +' und jetzt:'+this.momentjs( this.timestampLocal ).format('YYMMDD'));
    // Infos nicht nur einmal am Tag lesen: wird ein Gottesdienst kurzfristig abgesagt (#cancelled),
    // soll die Seite das beim nächsten Öffnen zeigen und den nächsten stattfindenden anzeigen
    if (this.momentjs( this.timestampLocal ).diff(this.momentjs( this.AppPageGodiTimestamp ), 'minutes') >= this.godiReloadMinutes) {
      this.AppPageGodiTimestamp = 12345;
    }
    //this.AppPageGoDiQRcheckinCode
    //2021-03-29 always go through setup things - else some things are not actualized..
    this.setUpThings();
    /*
    if (this.momentjs( this.AppPageGodiTimestamp ).format('YYMMDD') != this.momentjs( this.timestampLocal ).format('YYMMDD')) {
      //we have a new day - read new data
      debugLog('ivde: timestamp differs -> gotoSetup');
      this.setUpThings();
    } else if (this.isGodiToday) {
      //if we are at event day pass through setUpThings each time we enter the page (as we have to react on time changes)
      debugLog('ivde: godi today -> gotoSetup anyway');
      this.setUpThings();
    } else if (this.AppPageGodiQRcheckin && !this.isUserLoggedIn) {
      //this occurs if user has just logged in - need to read QR code
      this.nativeStorage.getItem('currentUser').then((user)=>{
        this.personid = user.personid;
        debugLog('Yes - logged in!! personID='+this.personid);
        this.isUserLoggedIn = true;
        this.getQRCode(this.personid, this.groupid);
      });
      
    }
    */
  }

  ngOnDestroy() {
    this.networkListener?.remove();
  }

  ionViewWillLeave() {
    debugLog('clear timeout');
    clearTimeout(this.timeout);
  }

  /** true, wenn die heruntergeladene Datei ein echtes PDF ist (beginnt mit "%PDF") */
  private async isPdfFile(path: string): Promise<boolean> {
    try {
      const file = await Filesystem.readFile({ path, directory: Directory.Data });
      if (typeof file.data === 'string') {
        // ohne encoding liefert readFile Base64; "%PDF" = "JVBER" in Base64
        return file.data.startsWith('JVBER');
      }
      return (await file.data.slice(0, 4).text()) === '%PDF';
    } catch (error) {
      debugLog('Predigtskript konnte nicht gelesen werden', error);
      return false;
    }
  }

  //display Skript with fileopener
  public async showSkript() {
    await FileOpener.open({ filePath: this.SkriptPathLocal, contentType:'application/pdf'})
//        .open(this.SkriptPathLocal, "application/pdf")
      //2023-11-29 taken from predigt-element. works now on android. Need to check in iOS!!
        .then(() => debugLog("File is opened"))
        .catch(e => debugLog("Error opening file", e));
  }

  launchZoomMeeting1(){
    debugLog("launch Zoom Meeting with:");
    debugLog(this.ZoomLink);
    this.openWebsite(this.ZoomLink);
  }
  async launchZoomMeeting2(){
    //depreceated
    //let url = 'zoomus://zoom.us/join?confno=81114830864&pwd=N2JBaWgyMjhod0YwcUg3K0lqNlRGUT09&zc';
  
    const modal = await this.modalController.create({
      component: GeneralPage,
      componentProps: {
        "paramTitle": 'english translation',
        "paramText": 'english translation is provided within the Zoom App. Please watch the the short screencast below to learn how to switch to the english translation within zoom and then confirm with the Okay button below the screencast.',
        "paramShowHowto": true
      }
   });
   await modal.present();
   await modal.onDidDismiss();

    debugLog("launch Zoom Meeting with:");
    debugLog(this.ZoomLink);
    this.openWebsite(this.ZoomLink);
  }
  launchLiveVoice(){
    debugLog("launch launchLiveVoice with:");
    debugLog(this.LiveVoiceLink);
    this.openWebsite(this.LiveVoiceLink);
  }
  launchYTlive(){
    debugLog("launch Youtube with:");
    debugLog(this.YTLink);
    this.openWebsite(this.YTLink);
  }

  openWebsite(url){
    this.platform.ready().then(async () => {
      InAppBrowser.openInSystemBrowser({url, options:DefaultSystemBrowserOptions});
    });
  }
  async openModal(modalTitle, modalText, modalShowZoomHowto) {
    const modal = await this.modalController.create({
      component: GeneralPage,
      componentProps: {
        "paramTitle": modalTitle,
        "paramText": modalText,
        "paramShowHowto": modalShowZoomHowto
      }
    });

    modal.onDidDismiss().then((dataReturned) => {
      if (dataReturned !== null) {
        this.modalDataReturned = dataReturned.data;
        //alert('Modal Sent Data :'+ dataReturned);
      }
    });

    return await modal.present();
  }
  helpZoom() {
    this.openModal(this.translate.instant('GODI.ZOOM_TITLE'), this.translate.instant('GODI.ZOOM_TEXT'), false);
  }
  helpLiveVoice() {
    this.openModal(this.translate.instant('GODI.LIVEVOICE_TITLE'), this.translate.instant('GODI.LIVEVOICE_TEXT'), false);
  }
  helpYT() {
    this.openModal(this.translate.instant('GODI.YT_TITLE'), this.translate.instant('GODI.YT_TEXT'), false);
  }

  async doRefresh(event) {
    if (await this.userState.refreshOfflineAbbrechen(event)) {
      return;
    }
    debugLog('Refresh...');
    // Zeitstempel zurücksetzen, damit setUpThings() die Infos neu vom Server liest
    // (sonst wird nur einmal pro Tag geladen und der Swipe bewirkt nichts)
    this.AppPageGodiTimestamp = 12345;
    this.pendingGoDiLoad = undefined;
    try {
      await this.ionViewDidEnter();
      await this.pendingGoDiLoad;
    } finally {
      event?.target?.complete();
    }
  }

  //temp
  public async reset() {
    this.AppPageGodiTimestamp = 12345; //reset
    await Preferences.remove({key: 'AppPageStorage'});
    await Preferences.remove({key: 'CheckinDataStorage'});
    debugLog('made a reset');
  }
    //temp
    public async check() {
      await Preferences.get({key: 'AppPageStorage'}).then((result)=>{
        const AppPg = JSON.parse(result.value);
        debugLog('Check Infos from AppStorage: timestamp:'+AppPg.godi_timestamp+' InfoDate:'+AppPg.godi_infodate+
        ' AppPageGodiInfo:'+AppPg.godi_info+' AppPageGodiInfotext='+AppPg.godi_infotext+', AppPageGodiQRcheckin='+AppPg.godi_qrcheckin);
      });
      await Preferences.get({key: 'CheckinDataStorage'}).then((result)=>{
        const GodiCheck = JSON.parse(result.value);
        debugLog('GoDi Checkin Infos:');
        debugLog(GodiCheck);
      });
      await Preferences.get({key: 'currentUser'}).then((result)=>{
        const currentUser = JSON.parse(result.value);
        debugLog('currentUser Infos:');
        debugLog(currentUser);
      });
    }
    //temp
    public fakeTimestamp() {
      this.AppPageGodiTimestamp = 1234;
      this.saveGoDiInfo();
    }
    public setFakeNow() {
      this.timestampLocal = this.fakeNow;
      debugLog('just set fake Timestamp: '+this.fakeNow);
      this.isFakeNow = true;
    }


    //new method to download file withouth FileTransfer Plugin - did not work
    /*
    private downloadFileAndStore(url) {
      //
      const filePath = this.file.dataDirectory + MEDIA_FOLDER_NAME + '/' + 'skript.pdf';      
      //const filePath = this.file.dataDirectory + fileName;
                       // for iOS use this.file.documentsDirectory
      this.nativeHTTP.downloadFile(url, {}, {}, filePath).then(response => {
         // prints 200
         debugLog('Predigtskript download - success block...', response);
         this.SkriptPathLocal = filePath;
         this.SkriptAvailable=1;
      }).catch(err => {
          // prints 403
          debugLog('Predigtskript download - error block ... ', err.status);
          // prints Permission denied
          debugLog('Predigtskript download - error block ... ', err.error);
          this.SkriptAvailable=-1;
      })
   }
   */
}
