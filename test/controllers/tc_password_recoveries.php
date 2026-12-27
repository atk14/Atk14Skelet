<?php
/**
 *
 * @fixture users
 */
class TcPasswordRecoveries extends TcBase{

	function test_create_new(){
		$client = $this->client;

		$client->get("password_recoveries/create_new");
		$this->assertEquals(200,$client->getStatusCode());

		// an unknown login
		$ctrl = $client->post("password_recoveries/create_new",array(
			"login" => "nonexistent.user",
		));
		$this->assertEquals(200,$client->getStatusCode());
		$this->assertTrue($ctrl->form->has_errors());
		$this->assertStringContains("There is no such user",$client->getContent());
		$this->assertEquals(0,count(PasswordRecovery::FindAll()));

		// a deactivated user - isPasswordRecoveryAllowed() folds this in, so only the generic
		// message is shown (avoids leaking account state to an unauthenticated requester)
		$ctrl = $client->post("password_recoveries/create_new",array(
			"login" => "inactive.user",
		));
		$this->assertEquals(200,$client->getStatusCode());
		$this->assertTrue($ctrl->form->has_errors());
		$this->assertStringContains("Password reset for this user is disabled",$client->getContent());
		$this->assertEquals(0,count(PasswordRecovery::FindAll()));

		// a user without an email address - same generic message, for the same reason
		$no_email_user = User::CreateNewRecord(array("login" => "no.email.user","password" => "secret"));
		$ctrl = $client->post("password_recoveries/create_new",array(
			"login" => "no.email.user",
		));
		$this->assertEquals(200,$client->getStatusCode());
		$this->assertTrue($ctrl->form->has_errors());
		$this->assertStringContains("Password reset for this user is disabled",$client->getContent());
		$this->assertEquals(0,count(PasswordRecovery::FindAll()));

		// password recovery is disabled for the superadmin account
		$admin = User::GetInstanceById(User::ID_SUPERADMIN);
		$admin->s("email","admin@example.com");
		$ctrl = $client->post("password_recoveries/create_new",array(
			"login" => $admin->getLogin(),
		));
		$this->assertEquals(200,$client->getStatusCode());
		$this->assertTrue($ctrl->form->has_errors());
		$this->assertStringContains("Password reset for this user is disabled",$client->getContent());
		$this->assertEquals(0,count(PasswordRecovery::FindAll()));

		// a valid request
		$rambo = $this->users["rambo"];
		$ctrl = $client->post("password_recoveries/create_new",array(
			"login" => $rambo->getLogin(),
		));
		$this->assertEquals(303,$client->getStatusCode()); // redirected to "sent"
		$this->assertEquals(1,count(PasswordRecovery::FindAll()));

		$password_recovery = PasswordRecovery::FindFirst(array("order_by" => "id DESC"));
		$this->assertEquals($rambo->getId(),$password_recovery->getUserId());
		$this->assertEquals($rambo->getEmail(),$password_recovery->getEmail());
	}

	function test_create_new_throttling_after_repeated_failed_attempts(){
		$client = $this->client;

		// MAX_INVALID_LOGIN_ATTEMPTS (default 5) failed attempts are let through normally
		for($i = 0; $i < 5; $i++){
			$ctrl = $client->post("password_recoveries/create_new",array(
				"login" => "nonexistent.user.$i", // a different, unknown login each time
			));
			$this->assertEquals(200,$client->getStatusCode());
			$this->assertTrue($ctrl->form->has_errors());
			$this->assertStringContains("There is no such user",$client->getContent());
		}

		// the next attempt gets throttled, even for a valid, allowed user
		$rambo = $this->users["rambo"];
		$ctrl = $client->post("password_recoveries/create_new",array(
			"login" => $rambo->getLogin(),
		));
		$this->assertEquals(200,$client->getStatusCode());
		$this->assertTrue($ctrl->form->has_errors());
		$this->assertStringContains("Delay the form submission",$client->getContent());
		$this->assertEquals(0,count(PasswordRecovery::FindAll()));
	}

	function test_recovery_with_invalid_token(){
		$client = $this->client;

		$client->get("password_recoveries/recovery",array("token" => "bogus-token"));
		$this->assertEquals(404,$client->getStatusCode());
	}

	function test_recovery_with_expired_token(){
		$client = $this->client;

		$rambo = $this->users["rambo"];
		$password_recovery = PasswordRecovery::CreateNewRecord(array(
			"user_id" => $rambo,
			"email" => $rambo->getEmail(),
			"created_at" => date("Y-m-d H:i:s",strtotime("-3 hours")), // the link is valid for 2 hours
		));

		$client->get("password_recoveries/recovery",array("token" => $password_recovery->getToken()));
		$this->assertEquals(404,$client->getStatusCode());
	}

	function test_recovery_disabled_for_superadmin(){
		$client = $this->client;

		$admin = User::GetInstanceById(User::ID_SUPERADMIN);
		$password_recovery = PasswordRecovery::CreateNewRecord(array(
			"user_id" => $admin,
			"email" => "admin@example.com",
		));

		$client->get("password_recoveries/recovery",array("token" => $password_recovery->getToken()));
		$this->assertEquals(404,$client->getStatusCode());
	}

	function test_recovery(){
		$client = $this->client;

		$rambo = $this->users["rambo"];
		$old_password = $rambo->getPassword();

		$password_recovery = PasswordRecovery::CreateNewRecord(array(
			"user_id" => $rambo,
			"email" => $rambo->getEmail(),
		));
		$token = $password_recovery->getToken();

		$client->get("password_recoveries/recovery",array("token" => $token));
		$this->assertEquals(200,$client->getStatusCode());

		$ctrl = $client->post("password_recoveries/recovery",array(
			"token" => $token,
			"password" => "NewSecret456",
			"password_repeat" => "NewSecret456",
		));
		$this->assertEquals(303,$client->getStatusCode());
		$this->assertFalse($ctrl->form->has_errors());

		$rambo = User::GetInstanceById($rambo->getId());
		$this->assertNotEquals($old_password,$rambo->getPassword());
		$this->assertTrue($rambo->isPasswordCorrect("NewSecret456"));

		$password_recovery = PasswordRecovery::GetInstanceById($password_recovery->getId());
		$this->assertTrue($password_recovery->wasUsed());

		// the same (now used) token can not be used again
		$client->get("password_recoveries/recovery",array("token" => $token));
		$this->assertEquals(404,$client->getStatusCode());
	}
}
