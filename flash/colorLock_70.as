// colorLock.swf -> Sprite 70 frame 1

// NEW: added state variables
var moveCount = 0;

// NEW: wrapper for external interface
function emit(fn)
{
   if(flash.external.ExternalInterface.available)
   {
      var args = arguments.slice(1);
      args.unshift(fn);
      flash.external.ExternalInterface.call.apply(flash.external.ExternalInterface, args);
   }
}

// NEW: called after every move that actually changed the board
function reportMove(solved)
{
   moveCount = moveCount + 1;
   var now = new Date().getTime();
   emit("onGameMove", moveCount, now, solved);
}

// MODIFICATION: now returns true if the game was solved
function checkGame()
{
   trace(inner);
   trace(outer);
   var _loc2_ = 0;
   var _loc3_;
   var solved = false;
   while(_loc2_ < 4)
   {
      if(master[_loc2_] != outer[_loc2_] || master2[_loc2_] != inner[_loc2_])
      {
         break;
      }
      if(_loc2_ == 3 && master[_loc2_] == outer[_loc2_] && master2[_loc2_] == inner[_loc2_])
      {
         trace("complete");
         solved = true;
         center_mc.gotoAndStop(2);
         gameOn = false;
         _root.myGame.animOn(true);
         _root.myGame.errorPrompt("HQ","m9");
         _root.myGame.colorLockOpen = true;
         _loc3_ = setTimeout(timerFunction,"HQ",false,-2890);
      }
      _loc2_ = _loc2_ + 1;
   }
   return solved;
}
function timerFunction()
{
   _root.myGame.mapLocation("HQ",false,-2890);
}
function buildInner()
{
   var _loc2_ = new Array();
   var _loc1_ = 1;
   while(_loc1_ < 5)
   {
      trace(_loc1_);
      _loc2_.push(_loc1_);
      _loc1_ = _loc1_ + 1;
   }
   inner = new Array();
   var _loc4_;
   var _loc3_;
   while(_loc2_.length > 0)
   {
      _loc4_ = random(_loc2_.length) - 1;
      _loc3_ = _loc2_.splice(_loc4_,1);
      inner.push(parseInt(_loc3_));
   }
}
function buildOuter()
{
   var _loc2_ = new Array();
   var _loc1_ = 0;
   while(_loc1_ < 4)
   {
      trace(_loc1_);
      _loc2_.push(_loc1_);
      _loc1_ = _loc1_ + 1;
   }
   outer = new Array();
   var _loc4_;
   var _loc3_;
   while(_loc2_.length > 0)
   {
      _loc4_ = random(_loc2_.length) - 1;
      _loc3_ = _loc2_.splice(_loc4_,1);
      outer.push(parseInt(_loc3_));
   }
}
// MODIFICATION: emits the start time
function startGame()
{
   buildInner();
   buildOuter();
   var _loc2_ = 1;
   while(_loc2_ < 5)
   {
      _root.myMini["inner" + _loc2_ + "_mc"].gotoAndStop(inner[_loc2_ - 1] + 1);
      trace(inner[_loc2_ - 1]);
      _loc2_ = _loc2_ + 1;
   }
   _loc2_ = 1;
   while(_loc2_ < 5)
   {
      _root.myMini["outer" + _loc2_ + "_mc"].gotoAndStop(outer[_loc2_ - 1] + 1);
      trace(outer[_loc2_ - 1]);
      _loc2_ = _loc2_ + 1;
   }
   gameOn = true;

   moveCount = 0;
   emit("onGameStart", new Date().getTime());
}
// MODIFICATION: checked if truly moved
function moveInner(n)
{
   if(gameOn == true)
   {
      var moved = false;
      if(outer[n - 1] == 0)
      {
         _root.myMini["inner" + n + "_mc"].gotoAndStop(1);
         _root.myMini["outer" + n + "_mc"].gotoAndStop(inner[n - 1] + 1);
         outer[n - 1] = inner[n - 1];
         inner[n - 1] = 0;
         moved = true;
      }
      else if(n <= 3 && inner[n] == 0)
      {
         _root.myMini["inner" + n + "_mc"].gotoAndStop(1);
         _root.myMini["inner" + (n + 1) + "_mc"].gotoAndStop(inner[n - 1] + 1);
         inner[n] = inner[n - 1];
         inner[n - 1] = 0;
         moved = true;
      }
      else if(n == 4 && inner[0] == 0)
      {
         _root.myMini["inner" + n + "_mc"].gotoAndStop(1);
         _root.myMini.inner1_mc.gotoAndStop(inner[n - 1] + 1);
         inner[0] = inner[n - 1];
         inner[n - 1] = 0;
         moved = true;
      }
      else if(n >= 2 && inner[n - 2] == 0)
      {
         _root.myMini["inner" + (n - 1) + "_mc"].gotoAndStop(inner[n - 1] + 1);
         _root.myMini["inner" + n + "_mc"].gotoAndStop(1);
         inner[n - 2] = inner[n - 1];
         inner[n - 1] = 0;
         moved = true;
      }
      else if(n == 1 && inner[3] == 0)
      {
         _root.myMini.inner4_mc.gotoAndStop(inner[0] + 1);
         _root.myMini.inner1_mc.gotoAndStop(1);
         inner[3] = inner[0];
         inner[0] = 0;
         moved = true;
      }
      if(moved)
      {
         var solved = checkGame();
         reportMove(solved);
      }
   }
}
// MODIFICATION: check if truly moved
function moveOuter(n)
{
   if(gameOn == true)
   {
      var moved = false;
      if(inner[n - 1] == 0)
      {
         _root.myMini["inner" + n + "_mc"].gotoAndStop(outer[n - 1] + 1);
         _root.myMini["outer" + n + "_mc"].gotoAndStop(1);
         inner[n - 1] = outer[n - 1];
         outer[n - 1] = 0;
         moved = true;
      }
      else if(n <= 3 && outer[n] == 0)
      {
         _root.myMini["outer" + n + "_mc"].gotoAndStop(1);
         _root.myMini["outer" + (n + 1) + "_mc"].gotoAndStop(outer[n - 1] + 1);
         outer[n] = outer[n - 1];
         outer[n - 1] = 0;
         moved = true;
      }
      else if(n == 4 && outer[0] == 0)
      {
         _root.myMini["outer" + n + "_mc"].gotoAndStop(1);
         _root.myMini.outer1_mc.gotoAndStop(outer[n - 1] + 1);
         outer[0] = outer[n - 1];
         outer[n - 1] = 0;
         moved = true;
      }
      else if(n >= 2 && outer[n - 2] == 0)
      {
         _root.myMini["outer" + (n - 1) + "_mc"].gotoAndStop(outer[n - 1] + 1);
         _root.myMini["outer" + n + "_mc"].gotoAndStop(1);
         outer[n - 2] = outer[n - 1];
         outer[n - 1] = 0;
         moved = true;
      }
      else if(n == 1 && outer[3] == 0)
      {
         _root.myMini.outer4_mc.gotoAndStop(outer[0] + 1);
         _root.myMini.outer1_mc.gotoAndStop(1);
         outer[3] = outer[0];
         outer[0] = 0;
         moved = true;
      }
      if(moved)
      {
        var solved = checkGame();
        reportMove(solved);
      }
   }
}
myMini = this;
_root.myMini = myMini;
master = [1,2,3,4];
master2 = [1,2,3,0];
if(master == inner)
{
   trace("wham");
}
startGame();